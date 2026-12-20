if(!Recording)throw Error('Missing dataset. Check the data directory.')
let Demo=Recording
let Tracks=Recording
const Clips={valid:metric=>['x','y','f2','f3','f4','f5','move','state'].includes(metric)}
