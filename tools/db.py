import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "outputs/module-deps"))
import duckdb


def build(profile, dest):
    target = dest / profile
    target.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target) as work:
        tmp = Path(work)
        raw = tmp / "records.ndjson"
        with raw.open("wb") as out:
            subprocess.run(["node", "tools/observations.cjs", profile], cwd=ROOT, stdout=out, check=True)
        db = duckdb.connect()
        db.execute("SET threads=2")
        with raw.open(encoding="utf-8") as fp:
            meta = json.loads(fp.readline())
            db.execute("CREATE TABLE raw(win INTEGER,entity_id VARCHAR,observation_id VARCHAR,start_us BIGINT,end_us BIGINT,features DOUBLE[],labels INT[])")
            with (tmp / "rows.json").open("w", encoding="utf-8") as data:
                for line in fp:
                    data.write(line)
        file = (tmp / "rows.json").as_posix().replace("'", "''")
        db.execute(f"""INSERT INTO raw SELECT (json[0])::INT,(json->>1),(json->>2),
                  (json[3])::BIGINT,(json[4])::BIGINT,(json[5])::DOUBLE[],(json[6])::INTEGER[]
                  FROM read_ndjson_objects('{file}')""")
        tables = {}

        def table(name, columns, rows):
            db.execute(f"CREATE TABLE {name}({columns})")
            if rows:
                db.executemany(f"INSERT INTO {name} VALUES ({','.join('?' for _ in rows[0])})", rows)
            tables[name] = 0

        def select(name, statement):
            db.execute(f"CREATE TABLE {name} AS {statement}")
            tables[name] = 0

        table("datasets", "dataset_id VARCHAR, schema_version INT", [[meta["id"], 1]])
        recs, clips, entities, members, streams = [], [], [], [], []
        for r in meta["recordings"]:
            key = r["recording_id"]
            recs.append([key, meta["id"], r["name"], r["fps"]])
            clips.append([key + "/clip", key, r["origin_us"], r["origin_us"] + r["duration_us"]])
            for kind in ("pose", "video"):
                if kind in meta["capabilities"]:
                    streams.append([key, kind, r["origin_us"], r["fps"]])
            for layer, groups in meta["sets"].items():
                for ids in groups:
                    eid = f"{key}/{layer}/" + "-".join(map(str, ids))
                    entities.append([eid, key, layer])
                    members.extend([[eid, key + "/individual/" + str(i)] for i in ids])
        table("recordings", "recording_id VARCHAR, dataset_id VARCHAR, recording_name VARCHAR, fps DOUBLE", recs)
        table("clips", "clip_id VARCHAR, recording_id VARCHAR, start_us BIGINT, end_us BIGINT", clips)
        table("entities", "entity_id VARCHAR, recording_id VARCHAR, layer VARCHAR", entities)
        table("entity_members", "entity_id VARCHAR, individual_id VARCHAR", members)
        table("streams", "recording_id VARCHAR, kind VARCHAR, origin_us BIGINT, fps DOUBLE", streams)
        table("events", "recording_id VARCHAR, kind VARCHAR, start_us BIGINT, end_us BIGINT", [])
        table("analysis_runs", "slot INT, run_id VARCHAR, model VARCHAR, description VARCHAR, window_us BIGINT",
              [[i, r["run_id"], r["name"], r["description"], r["window_us"]] for i, r in enumerate(meta["runs"])])
        table("features", "layer VARCHAR, slot INT, feature_id VARCHAR, unit VARCHAR",
              [[l, i, f["feature_id"], f["unit"]] for l, ff in meta["features"].items() for i, f in enumerate(ff)])
        select("observations", "SELECT observation_id, entity_id, start_us, end_us, win FROM raw")
        select("cluster_assignments", "SELECT observation_id, run_id, labels[slot+1] AS state_id FROM raw CROSS JOIN analysis_runs")
        select("feature_values", """SELECT observation_id, feature_id, r.features[f.slot+1] AS value
               FROM raw r JOIN entities USING(entity_id) JOIN features f USING(layer)""")
        for name in tables:
            tables[name] = db.execute(f"SELECT count(*) FROM {name}").fetchone()[0]
            file = (tmp / (name + ".parquet")).as_posix().replace("'", "''")
            db.execute(f"COPY {name} TO '{file}' (FORMAT PARQUET, COMPRESSION ZSTD)")
        for name, fields in (("observations", "observation_id"), ("cluster_assignments", "observation_id,run_id"),
                             ("feature_values", "observation_id,feature_id")):
            if db.execute(f"SELECT count(*) FROM (SELECT DISTINCT {fields} FROM {name})").fetchone()[0] != tables[name]:
                raise ValueError(name)
        if tables["cluster_assignments"] != len(meta["runs"]) * tables["observations"]:
            raise ValueError("Missing labels")
        if db.execute("SELECT count(*) FROM cluster_assignments WHERE state_id IS NULL OR state_id < 0").fetchone()[0]:
            raise ValueError("Missing cluster assignment")
        if db.execute("SELECT count(*) FROM feature_values WHERE value IS NULL OR NOT isfinite(value)").fetchone()[0]:
            raise ValueError("Bad feature value")
        db.close()
        for file in tmp.glob("*.parquet"):
            file.replace(target / file.name)
        (target / "dataset.json").write_text(json.dumps(dict(meta, tables=tables), ensure_ascii=True, indent=2), encoding="utf-8")
        print(profile, tables)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("profiles", nargs="+", choices=["demo", "oft", "clips"])
    for profile in ap.parse_args().profiles:
        dest = ROOT / "data/db"
        build(profile, dest)
