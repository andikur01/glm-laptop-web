import { zipSync, strToU8, Unzip, UnzipInflate, UnzipPassThrough, unzipSync } from 'fflate'
const z = zipSync({ 'a/b.txt': strToU8('hello chat'), 'a/c.jpg': strToU8('x'.repeat(5000)), 'v.mp4': strToU8('y'.repeat(3000000)) })
console.log('zip dibuat:', z.length, 'bytes')
const out = {}
let nfile = 0
const uz = new Unzip()
uz.register(UnzipPassThrough)
uz.register(UnzipInflate)
uz.onfile = (f) => {
  nfile++
  const pot = []
  f.ondata = (err, data, final) => {
    if (err) { console.log('ERR ondata:', err); return }
    if (data) pot.push(data)
    if (final) out[f.name] = Buffer.concat(pot.map(p => Buffer.from(p))).length
  }
  f.start()
}
const CH = 64 * 1024
for (let o = 0; o < z.length; o += CH) {
  const habis = o + CH >= z.length
  uz.push(z.subarray(o, habis ? z.length : o + CH), habis)
}
console.log('file dilewati stream:', nfile, '| hasil:', out)
console.log('bandingkan unzipSync:', Object.keys(unzipSync(z)))
