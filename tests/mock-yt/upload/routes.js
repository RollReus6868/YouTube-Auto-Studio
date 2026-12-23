// Trang gia: hop thoai "Tai video len" cua YouTube Studio (src/flows/upload.js).
// /studio/channel/UC.../videos/upload?d=ud: trang Noi dung + hop thoai tai len tu mo.
// Ket thuc (bam Xuat ban / Luu / Len lich) -> su kien { type: 'upload', ... } (server.events) va server.uploadsDb.
// Kenh dang chon trong phien (cookie MOCK_CH cua tests/mock-yt/accounts) duoc ghi kem de bai kiem doi chieu.
const fs = require('fs')
const path = require('path')

const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => {
  const i = c.indexOf('=')
  return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]
}))

module.exports = [
  // cu the hon route Noi dung cua optimize (/videos/upload...) va route bat-tat-ca /studio/channel/UC... cua accounts
  [/^\/studio\/channel\/(UC[\w-]{22})\/videos\/upload\?(?:[^#]*&)?d=ud(?:&[^#]*)?$/, (req, res, m) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    const data = { uc: m[1], cookieCh: cookies(req).MOCK_CH || '' }
    res.end(fs.readFileSync(path.join(__dirname, 'upload.html'), 'utf8').replace('/*DATA*/null', JSON.stringify(data)))
  }],
  // HTML that (an danh) cua Studio: hop thoai tai len o buoc chon tep + "Ban da hoan tat" (tests/flows/upload.test.js)
  [/^\/studio\/that-upload\/chon-tep$/, 'that-chon-tep.html'],
  // HTML that: buoc "Kiem tien" (kenh da bat kiem tien, loi-trang 19/11/2026) + hop thoai Bat/Tat
  // HTML that: o The cau truc moi + thanh "Đang tải lên 1/1" (loi-trang 21/12/2026)
  [/^\/studio\/that-upload\/the-thu-nho$/, 'that-the-thu-nho.html'],
  [/^\/studio\/that-upload\/kiem-tien$/, 'that-kiem-tien.html'],
  // HTML that: hop thoai "Chung toi van dang kiem tra video cua ban" cua kenh kiem tien (loi-trang 27/11/2026)
  [/^\/studio\/that-upload\/kiem-tra-kiem-tien$/, 'that-kiem-tra-kiem-tien.html'],
  [/^\/studio\/__upload\/done$/, (req, res, m, server) => {
    let body = ''
    req.setEncoding('utf8') // ghep chu dung UTF-8 khi than yeu cau den thanh nhieu manh (ky tu nhieu byte bi cat)
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      const u = JSON.parse(body)
      ;(server.uploadsDb = server.uploadsDb || []).push(u)
      server.events.push({ type: 'upload', ...u })
      res.end('ok')
    })
  }],
]
