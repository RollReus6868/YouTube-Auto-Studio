// Bai kiem cho src/flows/upload.js voi hop thoai tai len gia tests/mock-yt/upload (theo cac buoc nguoi dung quay)
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const zlib = require('zlib')
const { uploadVideo, uploadPhase, LABELS, SEL, _t } = require('../../src/flows/upload')
const { defaultTemplate, keepAll, fmtStudioDate } = require('../../src/optimize-template')
const { ACCOUNTS } = require('../mock-yt/accounts/routes')

const UC = 'UCup0000000000000000test'
const EMAIL = 'athang@versee.net'
const NUTSHELL = ACCOUNTS[EMAIL].channels.find((c) => c.name === 'Dark Bible - in a Nutshell').uc
const CHANNEL_DESC = 'Donate to Us: https://example.org/donate\nGet the ebook here: https://example.org/ebook'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// PNG that (giai ma duoc) kich thuoc w x h
function png(file, w, h) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x80); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
  return file
}
const files = (tmp) => {
  const video = path.join(tmp, 'Bí ẩn tập 7.mp4')
  fs.writeFileSync(video, Buffer.alloc(256 * 1024, 1))
  const srt = path.join(tmp, 'phude.vi.srt')
  fs.writeFileSync(srt, '1\n00:00:01,000 --> 00:00:02,000\nXin chào\n')
  return { video, thumb: png(path.join(tmp, 'thumbnail.png'), 128, 72), srt }
}
// tinh huong cho trang gia (localStorage 'up-<ten>', cung goc voi trang Studio gia)
const flags = async (ctx, f) => {
  await ctx.page.goto(`${ctx.mock.base}/studio/__chua-co-trang`)
  await ctx.page.eval((f) => { localStorage.clear(); for (const [k, v] of Object.entries(f)) localStorage.setItem(`up-${k}`, JSON.stringify(v)) }, f)
}
// dang nhap tai khoan gia + chon kenh "Dark Bible - in a Nutshell" (trang tong quan kenh co nut tai len)
const login = async (ctx) => {
  await ctx.page.goto(`${ctx.mock.base}/studio/__login?email=${encodeURIComponent(EMAIL)}`)
  await ctx.page.goto(`${ctx.mock.base}/studio/__switch?uc=${NUTSHELL}`)
  return NUTSHELL
}
const uploads = async (mock) => { await sleep(200); return mock.events.filter((e) => e.type === 'upload') }
const TITLE = 'Bí ẩn rừng Amazon | Tập 7'
const DESC = 'Tập 7: đi sâu vào rừng.\n\nĐăng ký kênh nhé!\n#bian #rung'
const JOB = (f, extra = {}) => ({
  uc: UC, file: f.video, title: TITLE, description: DESC, tags: ['bí ẩn', 'rừng amazon'], playlists: [], madeForKids: false, thumbnail: f.thumb, subtitles: [],
  privacy: 'public', publishAt: null, notifySubscribers: true, template: keepAll(), ...extra,
})
const run = (ctx, job, o = {}) => {
  const steps = []
  const progress = []
  const p = uploadVideo(ctx.page, job, { urls: ctx.urls, log: (l, m) => ctx.logs.push(`${l} ${m}`), onStep: (s) => steps.push(s), onProgress: (n) => progress.push(n), ...o })
  return { p, steps, progress }
}
const shots = () => { const d = path.join(os.tmpdir(), 'ya-flow-shots'); return fs.existsSync(d) ? fs.readdirSync(d) : [] }
const inDays = (d, h, m = 0) => { const t = new Date(); t.setDate(t.getDate() + d); t.setHours(h, m, 0, 0); return t }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

module.exports = [
  ['nhan tien do tai len (Viet / Anh)', async () => {
    assert.deepEqual(uploadPhase('Đã tải được 5% ... Còn 4 phút'), { phase: 'uploading', pct: 5 })
    assert.deepEqual(uploadPhase('Đang tải lên 45% ... Còn 2 phút'), { phase: 'uploading', pct: 45 })
    assert.deepEqual(uploadPhase('Uploading 7% ... 3 minutes left'), { phase: 'uploading', pct: 7 })
    // 100% chua xong: YouTube con xac nhan (roi trang luc nay = video ket o "Đang tải lên 100%")
    assert.deepEqual(uploadPhase('Đã tải được 100% ... Còn 0 giây'), { phase: 'finishing', pct: 100 })
    assert.equal(uploadPhase('Uploading 100% ... 0 seconds left').phase, 'finishing')
    assert.equal(uploadPhase('Đã hoàn tất quá trình tải lên ... Quá trình xử lý sẽ sớm bắt đầu').phase, 'uploaded')
    assert.equal(uploadPhase('Tải lên hoàn tất ... Quá trình xử lý sẽ sớm bắt đầu').phase, 'uploaded')
    assert.equal(uploadPhase('Đã tải lên xong ... Đang kiểm tra').phase, 'uploaded')
    assert.equal(uploadPhase('Processing SD version...').phase, 'uploaded')
    assert.equal(uploadPhase('Đã kiểm tra xong. Không phát hiện vấn đề nào.').phase, 'uploaded')
    assert.equal(uploadPhase('Đã đạt đến giới hạn tải lên hằng ngày').phase, 'error')
    assert.equal(uploadPhase('').phase, '')
  }],

  ['dang theo dung video quay: trang tong quan -> nut tai len, mo ta giu mo ta kenh, mau mac dinh trong hop thoai, man hinh ket thuc, Van xuat ban', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, {})
    const uc = await login(ctx)
    const h0 = ctx.mock.hits.length
    const { p, steps, progress } = run(ctx, JOB(f, { uc, template: defaultTemplate(), channelName: 'Dark Bible - in a Nutshell' }))
    const r = await p
    const [u] = await uploads(ctx.mock)
    assert(u, 'da bam Luu')
    const hits = ctx.mock.hits.slice(h0)
    assert(hits.includes(`GET /studio/channel/${uc}`), `mo trang tong quan kenh: ${hits.join(', ')}`)
    assert(!hits.some((h) => /d=ud/.test(h)), 'khong can duong dan ?d=ud')
    assert.equal(r.id, u.id)
    assert.equal(r.url, `https://youtu.be/${u.id}`)
    assert.deepEqual([u.uc, u.cookieCh], [uc, uc])
    assert.deepEqual([u.file, u.size], ['Bí ẩn tập 7.mp4', 256 * 1024])
    assert.equal(u.title, TITLE, 'thay ten tep Studio tu dien bang tieu de')
    assert.equal(u.description, `${CHANNEL_DESC}\n\n${DESC}`, 'giu mo ta co san cua kenh, xuong 2 dong roi them mo ta')
    assert.equal(u.thumbnail, 'thumbnail.png')
    assert.deepEqual(u.playlists, ['Bible - in a Nutshell', 'Bible - in a Nutshell (Podcast)'], 'tich het danh sach phat cua kenh (mau: tu chon 3)')
    assert.equal(u.kids, 'NOT_MFK')
    assert.deepEqual([u.paid, u.ai], ['no', 'yes'])
    assert.deepEqual(u.tags, ['Bible in a Nutshell', 'Bí ẩn rừng Amazon | Tập 7', 'bí ẩn', 'rừng amazon'], 'giu the co san + tieu de + the cua video')
    assert.deepEqual([u.language, u.titleLanguage], ['Tiếng Anh (Hoa Kỳ)', 'Tiếng Anh (Hoa Kỳ)'], 'ngon ngu giu mac dinh')
    assert.equal(u.recDate, fmtStudioDate(new Date()), 'ngay quay = hom nay')
    assert.equal(u.location, 'United States')
    assert.deepEqual([u.license, u.embed, u.notify], ['Giấy phép chuẩn của YouTube', true, true])
    assert.equal(u.remix, 'Không cho phép phối lại')
    assert.deepEqual([u.category, u.comments, u.showLikes], ['Mọi người và blog', 'Bật', true])
    assert.equal(u.endscreen, 'Lấy màn hình kết thúc của video gần đây nhất')
    assert.equal(u.visibility, 'PUBLIC')
    assert.equal(u.earlyDone, false, 'cho tai len xong moi bam Luu')
    assert.equal(u.anyway, true, 'bam "Vẫn xuất bản" khi Studio con kiem tra')
    assert(ctx.mock.events.some((e) => e.type === 'checks-warning'))
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
    assert.deepEqual(r.missed, [])
    for (const k of ['playlists', 'paidPromotion', 'ai', 'tags', 'recordingDate', 'location', 'remix', 'endScreen']) assert(r.applied.includes(k), `da dat ${k}: ${r.applied}`)
    assert.equal(r.schedule, null)
    assert(progress.length && progress[progress.length - 1] === 100, `tien do: ${progress}`)
    for (const s of ['open', 'file', 'details', 'thumbnail', 'playlist', 'more', 'endscreen', 'visibility', 'wait', 'publish']) assert(steps.includes(s), `buoc ${s}: ${steps}`)
    assert(ctx.mock.events.some((e) => e.type === 'share-closed' && e.id === u.id), 'dong hop thoai chia se')
    assert.deepEqual([r.monetization, r.adRating, u.monetization], ['', '', ''], 'kenh chua bat kiem tien: khong co buoc Kiem tien')
  }],

  ['len lich (chua dang nhap: trang tong quan khong mo -> ?d=ud khong tu mo -> Tao -> Tai video len), mau giu nguyen het', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nodialog: true, nocheckwarn: true })
    const h0 = ctx.mock.hits.length
    const at = inDays(3, 19, 0)
    const r = await run(ctx, JOB(f, { thumbnail: null, tags: [], publishAt: at.toISOString(), privacy: 'private' })).p
    const [u] = await uploads(ctx.mock)
    assert(ctx.mock.hits.slice(h0).includes(`GET /studio/channel/${UC}/videos/upload?d=ud`), 'mo bang ?d=ud')
    assert.equal(u.visibility, 'SCHEDULE')
    assert.equal(u.scheduleDate, `${at.getDate()} thg ${at.getMonth() + 1}, ${at.getFullYear()}`)
    assert.equal(u.scheduleTime, '19:00')
    assert.equal(r.schedule, at.toISOString())
    assert.equal(r.id, u.id)
    assert.equal(u.description, `${CHANNEL_DESC}\n\n${DESC}`)
    assert.deepEqual([u.playlists, u.paid, u.ai, u.recDate, u.location, u.endscreen, u.anyway], [[], '', '', '', '', '', false], 'mau giu nguyen: khong dung toi muc nao')
    assert.deepEqual(u.tags, ['Bible in a Nutshell'])
    assert.deepEqual(r.missed, [])
  }],

  ['Studio tieng Anh, tai len cham, buoc Kiem tien, Kiem tra khoa nut Tiep, khong co nut tai len -> Tao -> Tai video len', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { en: true, slow: true, monet: true, checkswait: true, noicon: true, morepl: true })
    const uc = await login(ctx)
    const at = inDays(2, 8, 30)
    const { p, progress } = run(ctx, JOB(f, { uc, madeForKids: true, publishAt: at.toISOString(), playlists: ['Sermons'], template: { ...defaultTemplate(), recordingDate: 'publish' } }))
    const r = await p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.lang, 'en')
    assert.equal(u.title, TITLE)
    assert.deepEqual([u.kids, u.paid, u.ai], ['MFK', 'no', 'yes'])
    assert.deepEqual(u.playlists, ['Bible - in a Nutshell', 'Bible - in a Nutshell (Podcast)', 'Sermons'], 'danh sach cua preset + tu chon 3 dau tien')
    assert.equal(u.remix, "Don't allow remixing")
    assert.equal(u.recDate, `${MONTHS[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`, 'ngay quay = ngay dang (len lich)')
    assert.equal(u.endscreen, 'Import from latest video')
    assert.equal(u.visibility, 'SCHEDULE')
    assert.equal(u.scheduleDate, `${MONTHS[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`)
    assert.equal(u.scheduleTime, '8:30 AM')
    assert.equal(u.earlyDone, false)
    assert(progress.filter((n) => n > 0 && n < 100).length >= 2, `tien do tang dan: ${progress}`)
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
    assert.deepEqual(r.missed, [])
    assert.deepEqual([u.monetization, u.adRating, r.monetization, r.adRating], ['ON', 'none', 'on', 'none'], 'Monetization: On + Ad suitability: None of the above')
  }],

  ['kenh da bat kiem tien (video quay 19/11/2026): Kiem tien -> Chon -> Bat -> Xong, Muc do phu hop -> Khong chua noi dung nao o tren -> Gui thong tin danh gia', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { monet: true, monetcallout: true, monetslow: true, nocheckwarn: true })
    const uc = await login(ctx)
    const { p, steps } = run(ctx, JOB(f, { uc, thumbnail: null }))
    const r = await p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.monetization, u.adRating], ['ON', 'none'], JSON.stringify(u))
    assert.deepEqual([r.monetization, r.adRating], ['on', 'none'])
    assert(ctx.mock.events.some((e) => e.type === 'monetization' && e.value === 'ON'))
    assert(ctx.mock.events.some((e) => e.type === 'ad-rating' && e.none === true))
    assert(steps.includes('monetization'), steps.join())
    assert.equal(u.visibility, 'PUBLIC')
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
    assert(ctx.logs.some((l) => /Đã chọn Kiếm tiền: "Bật"/.test(l)), ctx.logs.join('\n'))
    assert(ctx.logs.some((l) => /Đã gửi mức độ phù hợp để chạy quảng cáo/.test(l)), ctx.logs.join('\n'))
  }],

  ['kenh da bat kiem tien, dang ngay khi Studio chua kiem tra xong (loi that 27/11): hop thoai [Xuat ban] [Thay doi che do hien thi] -> bam Xuat ban', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { monet: true, checkmonet: true })
    const uc = await login(ctx)
    const r = await run(ctx, JOB(f, { uc, thumbnail: null })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.anyway, u.monetization, u.adRating], ['PUBLIC', true, 'ON', 'none'], JSON.stringify(u))
    assert(ctx.mock.events.some((e) => e.type === 'checks-monet'), 'co hien hop thoai kiem tra cua kenh kiem tien')
    assert(!ctx.mock.events.some((e) => e.type === 'checks-change-visibility'), 'khong bam "Thay doi che do hien thi"')
    assert(ctx.logs.some((l) => /bấm "Xuất bản"/.test(l)), ctx.logs.join('\n'))
    assert(r.id)
  }],

  ['Google hien "Xac minh danh tinh cua ban" giua luc dang tai (loi that 26/11): tool bao va CHO nguoi dung, xac minh xong thi lam tiep', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { monet: true, nocheckwarn: true, authdlg: 1200 })
    const uc = await login(ctx)
    const { p } = run(ctx, JOB(f, { uc, thumbnail: null }))
    // "nguoi dung" bam Tiep theo sau khi tool bao
    for (let t = 0; t < 60000 && !ctx.logs.some((l) => /Xác minh danh tính của bạn/.test(l)); t += 250) await new Promise((r) => setTimeout(r, 250))
    assert(ctx.logs.some((l) => /tool chờ tối đa 10 phút/.test(l)), ctx.logs.join('\n'))
    await new Promise((r) => setTimeout(r, 2500))
    assert(!ctx.mock.events.some((e) => e.type === 'upload'), 'chua dang khi con hop thoai xac minh')
    await ctx.page.eval(() => document.querySelector('ytcp-auth-confirmation-dialog #confirm-button').click())
    const r = await p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.monetization, u.adRating], ['PUBLIC', 'ON', 'none'], JSON.stringify(u))
    assert(ctx.mock.events.some((e) => e.type === 'auth-done'))
    assert(ctx.logs.some((l) => /Hộp thoại xác minh danh tính đã đóng: làm tiếp/.test(l)))
    assert.equal(r.warnings.filter((w) => /Xác minh danh tính/.test(w)).length, 1, r.warnings.join('\n'))
    assert(!r.warnings.some((w) => /Bỏ qua mục|Chưa gửi được/.test(w)), r.warnings.join('\n'))
  }],

  ['Studio tu chuyen sang trang Chi tiet video giua luc tai (loi that 21/11): giu trang toi khi tai xong, bao ro chua chon che do hien thi', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true, moveedit: 30, finishing: 6000 })
    const uc = await login(ctx)
    const err = await run(ctx, JOB(f, { uc, thumbnail: null })).p.then(() => null, (e) => e)
    assert(err, 'phai bao loi (chua chon che do hien thi)')
    assert.match(err.message, /tự chuyển sang trang Chi tiết video .*Tool đã giữ trang cho video tải xong.*đừng đăng lại/)
    assert(!/xoá bản nháp|Video có thể đã nằm/.test(err.message), err.message)
    const iMoved = ctx.mock.events.findIndex((e) => e.type === 'moved-edit')
    assert(iMoved >= 0, 'trang gia da chuyen trang')
    assert(ctx.mock.events.findIndex((e) => e.type === 'upload-finished') > iMoved, 'tool giu trang toi khi video tai xong')
    assert(/\/video\/[\w-]{11}\/edit/.test(ctx.page.url()), ctx.page.url())
  }],

  ['"Xac minh danh tinh" giua luc tai ma nguoi dung khong xac minh: het gio cho -> bao loi xac minh ro rang', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, authdlg: 500 })
    const uc = await login(ctx)
    await assert.rejects(run(ctx, JOB(f, { uc, thumbnail: null, verifyWaitMs: 3000 })).p, /YouTube yêu cầu xác minh danh tính.*Tool không tự xác minh/)
    assert(!ctx.mock.events.some((e) => e.type === 'upload'))
  }],

  ['kenh da bat kiem tien, cai dat Tat kiem tien: chon Tat, khong co buoc Muc do phu hop', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { monet: true, nocheckwarn: true })
    const uc = await login(ctx)
    const r = await run(ctx, JOB(f, { uc, thumbnail: null, monetize: 'off' })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.monetization, u.adRating], ['OFF', ''])
    assert.deepEqual([r.monetization, r.adRating], ['off', ''])
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['kenh da bat kiem tien, o Kiem tien da la Bat san: khong mo hop thoai, van gui Muc do phu hop', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { monet: true, monetpre: true, nocheckwarn: true, en: true })
    const uc = await login(ctx)
    const r = await run(ctx, JOB(f, { uc, thumbnail: null })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.monetization, u.adRating], ['ON', 'none'])
    assert(!ctx.mock.events.some((e) => e.type === 'monetization'), 'khong doi o Kiem tien')
    assert.equal(r.monetization, 'on')
    assert(ctx.logs.some((l) => /đã là "Bật" sẵn/.test(l)), ctx.logs.join('\n'))
  }],

  ['co phan mo ta mac dinh (Cai dat): thay mo ta Studio dien san bang mo ta da ghep, khong lap dong', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true })
    const full = `${DESC}\n\nỦng hộ kênh: https://example.org/ung-ho\nSách điện tử: https://example.org/sach`
    const r = await run(ctx, JOB(f, { thumbnail: null, description: full, replaceDescription: true })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.description, full, 'thay het mo ta Studio dien san')
    assert(!u.description.includes('Donate to Us'), 'khong con mo ta mac dinh cua kenh')
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
    assert(ctx.logs.some((l) => /Đã thay mô tả Studio điền sẵn/.test(l)), ctx.logs.join('\n'))
  }],

  ['phu de, danh sach phat moi (tu tao), rieng tu, tat thong bao, mau: ngon ngu, danh muc, giay phep, nhung, binh luan', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, {})
    const extra = path.join(ctx.tmp, 'phude.en.srt')
    fs.writeFileSync(extra, '1\n00:00:01,000 --> 00:00:02,000\nHello\n')
    const template = { ...keepAll(), language: 'Tiếng Việt', category: '27', license: 'creativeCommon', embeddable: 'no', comments: 'off' }
    const r = await run(ctx, JOB(f, { privacy: 'private', playlists: ['Sermons', 'Tập mới 2026'], subtitles: [{ file: f.srt, lang: 'vi' }, { file: extra, lang: 'en' }], notifySubscribers: false, template })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'PRIVATE')
    assert.deepEqual(u.playlists, ['Sermons', 'Tập mới 2026'])
    assert.deepEqual(ctx.mock.events.filter((e) => e.type === 'playlist-created').map((e) => e.name), ['Sermons', 'Tập mới 2026'])
    assert.deepEqual(u.subtitles, [{ name: 'phude.vi.srt', timing: 'UPLOAD_TIMED' }])
    assert.deepEqual([u.language, u.titleLanguage, u.category], ['Tiếng Việt', 'Tiếng Việt', 'Giáo dục'])
    assert.deepEqual([u.notify, u.license, u.embed, u.comments], [false, 'Creative Commons - Ghi công', false, 'Tắt'])
    assert.equal(u.endscreen, '')
    assert.equal(r.warnings.length, 1, r.warnings.join('\n'))
    assert.match(r.warnings[0], /Chưa thêm phụ đề phude\.en\.srt: hộp thoại tải lên chỉ thêm một phụ đề/)
    assert.deepEqual(r.missed, [])
    assert.deepEqual(r.applied.sort(), ['category', 'comments', 'embeddable', 'language', 'license', 'playlists', 'tags'], 'the cua video (job) cung tinh')
  }],

  ['kenh chua xac minh (khong tai duoc hinh thu nho), khong co muc phu de, ma video chi o hop thoai chia se, khong doc duoc tien do: Luu som roi giu trang toi khi tai xong', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nothumb: true, nosubs: true, noid: true, hidelabel: true })
    const r = await run(ctx, JOB(f, { subtitles: [{ file: f.srt, lang: 'vi' }] })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(r.id, u.id, 'doc ma o #share-url')
    assert.equal(u.thumbnail, '')
    assert.match(r.warnings.join('\n'), /Không đặt được hình thu nhỏ: .*xác minh số điện thoại/)
    assert.match(r.warnings.join('\n'), /Chưa thêm phụ đề phude\.vi\.srt/)
    assert(shots().some((x) => /dang-video-Hình-thu-nhỏ/.test(x)), 'luu anh trang khi bo qua hinh thu nho')
    assert.equal(u.earlyDone, true, 'bam Luu khi chua tai xong')
    const fin = ctx.mock.events.find((e) => e.type === 'upload-finished')
    assert(fin && fin.published, 'chi tra ve sau khi video tai len xong (hop thoai da dong)')
  }],

  ['HTML that (loi-trang 28/10): bo chon buoc chon tep, nut tai len / Tao, hop thoai "Ban da hoan tat" -> stale, nut Da hieu', async (ctx) => {
    await ctx.page.goto(`${ctx.urls.studio}/that-upload/chon-tep`)
    const p = ctx.page
    assert(await p.has(LABELS.uploadIcon), 'nut tai len #upload-icon')
    assert(await p.has(LABELS.create), 'nut Tao')
    assert.equal(await p.eval(() => document.querySelector('ytcp-uploads-dialog').getAttribute('workflow-step')), 'SELECT_FILES')
    assert.equal(await p.count({ selector: SEL.fileInput, hidden: true }), 1, 'o chon file input[name=Filedata]')
    assert.equal(await p.eval((t) => { const el = window.__ya.one(t); return el && el.closest('ytcp-button').id }, LABELS.selectFiles), 'select-files-button')
    assert.equal(await p.text(LABELS.selectFiles), 'Chọn tệp')
    assert.equal(await p.count({ selector: LABELS.closeDialog.any }), 1, 'nut Dong hop thoai')
    // buoc chon tep: chua co Tiep / Luu, chua co tien do, khong co loi (ytcp-error-section an)
    for (const k of ['next', 'done']) {
      assert.equal(await p.count({ selector: LABELS[k].any }), 0, `${k} dang an`)
      assert.equal(await p.count({ selector: LABELS[k].any, hidden: true }), 1, `${k} co trong hop thoai`)
    }
    assert.equal(await p.text({ selector: SEL.progress, hidden: true }), '')
    assert.equal(await p.count({ selector: SEL.title }), 0, 'chua toi trang Chi tiet')
    const b = await p.eval(_t.findBlocker, SEL, LABELS.trustStale, LABELS.verify)
    assert.equal(b.kind, 'stale')
    assert.match(b.text, /Bạn đã hoàn tất.*Hãy thử làm mới trang/)
    assert.equal(await p.text({ selector: LABELS.trustClose.any }), 'Đã hiểu')
  }],

  ['HTML that (loi-trang 21/12): the cau truc moi (khong con #chip-text), nut mo lai trong thanh "Đang tải lên 1/1", hop thoai chinh khong tinh la menu dang mo', async (ctx) => {
    const O = require('../../src/flows/optimize')._t
    await ctx.page.goto(`${ctx.urls.studio}/that-upload/the-thu-nho`)
    assert.deepEqual(await O.chipTexts(ctx.page), ['Dark Biblical Epics', 'AFTER 50 WHAT’S MONEY FOR?'])
    assert.equal(await O.popupOpen(ctx.page), false, 'khong co menu nao mo -> khong duoc bam Esc')
    assert.deepEqual(await _t.dialogState(ctx.page), { open: true, step: 'DETAILS' })
    const sel = await ctx.page.eval(_t.markMini, ['after 50, what’s money for.mp4'])
    assert.equal(await ctx.page.eval((s) => document.querySelector(s).getAttribute('aria-label'), sel), 'Chỉnh sửa video AFTER 50, WHAT’S MONEY FOR.mp4')
  }],

  ['the (tu khoa) giao dien Studio moi (loi that 21-23/12): nhan ra the, khong bam Esc lam dong hop thoai', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true })
    const uc = await login(ctx)
    const r = await run(ctx, JOB(f, { uc, thumbnail: null, template: { ...keepAll(), tagsMode: 'title', recordingDate: 'today', remix: 'none' } })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
    assert(u.tags.includes(TITLE) && u.tags.includes('bí ẩn'), JSON.stringify(u.tags))
    assert(!ctx.mock.events.some((e) => e.type === 'upload-parked'), 'hop thoai khong bi dong')
  }],

  ['mot muc loi khi khong co menu nao mo: KHONG bam Esc (Esc dong hop thoai tai len), cac muc sau van dat duoc', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true })
    const uc = await login(ctx)
    ctx.page.timeout = 5000
    // danh sach phat khong co trong kenh va vi tri khong co goi y -> hai muc loi mem
    const r = await run(ctx, JOB(f, { uc, template: { ...keepAll(), location: 'Xứ Không Có Thật', remix: 'none' }, thumbnail: path.join(ctx.tmp, 'khong-co.png') })).p
    const [u] = await uploads(ctx.mock)
    assert(r.warnings.length >= 1, 'co muc loi')
    assert(!ctx.mock.events.some((e) => e.type === 'upload-parked'), `hop thoai khong bi dong: ${ctx.logs.join('\n')}`)
    assert.match(u.remix, /Không cho phép phối lại|Don/i)
  }],

  ['hop thoai tai len bi dong giua chung (Esc / nut X) -> mo lai tu thanh "Đang tải lên 1/1", lam tiep du cac muc', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true, reopenless: true })
    const uc = await login(ctx)
    let closed = 0
    const o = { onStep: () => {}, log: (l, m) => ctx.logs.push(`${l} ${m}`) }
    const p = uploadVideo(ctx.page, JOB(f, { uc, thumbnail: null, template: { ...keepAll(), tagsMode: 'title', recordingDate: 'today', remix: 'none', comments: 'off' } }), { urls: ctx.urls, ...o })
    const t = setInterval(() => { ctx.page.eval(() => { const c = document.querySelectorAll('ytcp-uploads-dialog ytcp-chip').length; if (c && !window.__done1) { window.__done1 = 1; window.__park(); return 1 } return 0 }).then((n) => { closed += n || 0 }).catch(() => {}) }, 150)
    const r = await p.finally(() => clearInterval(t))
    const [u] = await uploads(ctx.mock)
    assert.equal(closed, 1, 'bai kiem da dong hop thoai')
    assert(ctx.mock.events.some((e) => e.type === 'upload-reopened'), ctx.logs.join('\n'))
    assert(!ctx.mock.events.some((e) => e.type === 'upload-cancelled'), 'khong bam Huy')
    assert(u.tags.includes(TITLE) && u.recDate && /Tắt|Off/.test(u.comments), JSON.stringify(u))
    assert.equal(r.warnings.length, 1, r.warnings.join('\n'))
    assert.match(r.warnings[0], /mở lại để làm tiếp/)
  }],

  ['hop thoai bi dong roi NGUOI DUNG tu mo lai: "Hiện thêm" bi thu gon -> tool mo ra lam tiep (loi that 23-25/12: khong thay Ngay quay)', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true, reopenless: true })
    const uc = await login(ctx)
    const p = run(ctx, JOB(f, { uc, thumbnail: null, template: { ...keepAll(), tagsMode: 'title', recordingDate: 'today', remix: 'none', comments: 'off' } })).p
    const t = setInterval(() => { ctx.page.eval(() => { if (!window.__done5 && document.querySelectorAll('ytcp-uploads-dialog ytcp-chip').length > 1) { window.__done5 = 1; window.__park(); document.querySelector('ytcp-multi-progress-monitor #progress-list li > button').click() } }).catch(() => {}) }, 100)
    const r = await p.finally(() => clearInterval(t))
    const [u] = await uploads(ctx.mock)
    assert(ctx.mock.events.some((e) => e.type === 'upload-reopened'), 'bai kiem da dong va mo lai')
    assert(ctx.logs.some((l) => /"Hiện thêm" đang bị thu gọn/.test(l)), ctx.logs.join('\n'))
    assert(u.recDate && /Không cho phép phối lại|Don/i.test(u.remix) && /Tắt|Off/.test(u.comments), JSON.stringify(u))
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['nguoi dung lo bam sang buoc khac khi tool dang dien Chi tiet -> quay ve Chi tiet lam tiep', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true })
    const uc = await login(ctx)
    const p = run(ctx, JOB(f, { uc, thumbnail: null, template: { ...keepAll(), tagsMode: 'title', recordingDate: 'today', remix: 'none' } })).p
    const t = setInterval(() => { ctx.page.eval(() => { if (!window.__done2 && document.querySelectorAll('ytcp-uploads-dialog ytcp-chip').length) { window.__done2 = 1; window.__goStep('video-elements') } }).catch(() => {}) }, 150)
    const r = await p.finally(() => clearInterval(t))
    const [u] = await uploads(ctx.mock)
    assert(ctx.logs.some((l) => /quay lại bước "Chi tiết"/.test(l)), ctx.logs.join('\n'))
    assert(u.recDate && u.tags.includes(TITLE), JSON.stringify(u))
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['hop thoai bi dong luc cho tai len -> mo lai, dat lai lich roi Luu', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true, finishing: 5000 })
    const uc = await login(ctx)
    const at = inDays(3, 9, 30)
    const p = run(ctx, JOB(f, { uc, thumbnail: null, publishAt: at.toISOString() }), { onStep: (s) => { if (s === 'wait') setTimeout(() => ctx.page.eval(() => { if (!window.__done3) { window.__done3 = 1; window.__park() } }).catch(() => {}), 800) } }).p
    const r = await p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'SCHEDULE'); assert.equal(u.scheduleTime, '09:30')
    assert.equal(u.earlyDone, false)
    assert(ctx.mock.events.some((e) => e.type === 'upload-reopened'))
    assert(r.id)
  }],

  ['hop thoai mat han, khong mo lai duoc: giu trang cho video tai xong roi bao ro (loi that 23/12: bo do o 30%)', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { slow: true, nocheckwarn: true, noreopen: true })
    const uc = await login(ctx)
    ctx.page.timeout = 3000
    const p = run(ctx, JOB(f, { uc, thumbnail: null }), { onStep: (s) => { if (s === 'visibility') setTimeout(() => ctx.page.eval(() => { if (!window.__done4) { window.__done4 = 1; window.__park() } }).catch(() => {}), 50) } }).p
    const err = await p.then(() => null, (e) => e)
    assert(err)
    assert.match(err.message, /đã tải lên xong và đang nằm trong Studio dạng bản nháp.*đừng đăng lại/)
    assert(ctx.mock.events.some((e) => e.type === 'upload-finished'), 'tool giu trang toi khi tai xong')
  }],

  ['HTML that (loi-trang 27/11): hop thoai kiem tra cua kenh kiem tien - nut "Xuat ban" dung la #secondary-action-button, khong trung nut Luu', async (ctx) => {
    await ctx.page.goto(`${ctx.urls.studio}/that-upload/kiem-tra-kiem-tien`)
    const target = { text: LABELS.checksPublish.text, regex: LABELS.checksPublish.regex, selector: 'button, ytcp-button', within: { selector: SEL.checks, hidden: true } }
    const hit = await ctx.page.eval((t) => { const el = window.__ya.one(t); return el && [el.closest('ytcp-button').id, el.closest('ytcp-prechecks-warning-dialog') ? 'trong' : 'ngoai'] }, target)
    assert.deepEqual(hit, ['secondary-action-button', 'trong'])
  }],

  ['HTML that (loi-trang 19/11): buoc Kiem tien - nhan buoc, o "Chon", nut mo hop thoai, radio Bat / Tat, nut Xong', async (ctx) => {
    await ctx.page.goto(`${ctx.urls.studio}/that-upload/kiem-tien`)
    const p = ctx.page
    assert.equal(await _t.onMonetizationStep(p), true, 'dang o buoc Kiem tien')
    assert.equal(await _t.monetizationValue(p), '', 'chua chon (o hien "Chon")')
    assert.equal(await p.count({ selector: LABELS.monEdit.any, hidden: true }), 1, 'nut mo hop thoai Kiem tien (anh svg da bo nen khong co kich thuoc)')
    assert.equal(await p.count({ selector: SEL.monDialog }), 1, 'hop thoai Bat/Tat')
    for (const [k, id] of [['monOn', 'radio-on'], ['monOff', 'radio-off']]) {
      assert.equal(await p.eval((t) => { const el = window.__ya.one(t); return el && el.closest('tp-yt-paper-radio-button').id }, { ...LABELS[k], within: { selector: SEL.monDialog } }), id)
    }
    assert.equal(await p.eval((t) => { const el = window.__ya.one(t); return el && el.closest('ytcp-button').id }, { ...LABELS.monSave, within: { selector: SEL.monDialog } }), 'save-button')
    // bong goi y #monetization-callout: chi bo chon theo ma, trung dung MOT nut (khong trung nut Dong cua hop thoai tai len)
    assert.equal(await p.count({ ...LABELS.monCallout, hidden: true }), 1, 'nut Dong cua bong goi y')
    assert(!('text' in LABELS.monCallout) && !('regex' in LABELS.monCallout), 'khong tim nut Dong theo chu')
    assert.equal(await p.eval(_t.suitScan, LABELS.suitNone, LABELS.suitTitle), null, 'chua toi buoc Muc do phu hop')
  }],

  ['video dai: "Ban da hoan tat ... lam moi trang" 2 lan -> Da hieu, lam moi Studio, mo lai hop thoai, chon lai file -> dang duoc', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { trust: 2, nocheckwarn: true })
    const uc = await login(ctx)
    const h0 = ctx.mock.hits.length
    const r = await run(ctx, JOB(f, { uc, thumbnail: null, privacy: 'unlisted' })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'UNLISTED')
    assert.equal(r.id, u.id)
    assert.equal(ctx.mock.events.filter((e) => e.type === 'trust-shown').length, 2)
    assert.equal(ctx.mock.events.filter((e) => e.type === 'trust-closed').length, 2, 'bam "Đã hiểu" moi lan')
    assert.equal(ctx.mock.hits.slice(h0).filter((h) => h === `GET /studio/channel/${uc}`).length, 3, 'mo trang tong quan 1 lan + lam moi 2 lan')
    assert.equal(ctx.mock.events.filter((e) => e.type === 'upload-open').length, 3)
    assert.match(ctx.logs.join('\n'), /bấm "Đã hiểu", tải lại Studio rồi chọn lại file \(lần 1\/3\)/)
    assert.match(ctx.logs.join('\n'), /bấm "Đã hiểu", xoá bộ nhớ đệm của Studio \(giữ đăng nhập\) rồi chọn lại file \(lần 2\/3\)/)
    assert(shots().some((x) => /dang-video-ban-da-hoan-tat/.test(x)), 'luu anh trang khi gap hop thoai')
  }],

  ['Studio chua san sang (chon file < 2 giay sau khi mo hop thoai -> "Ban da hoan tat"): doi roi bam "Chon tep" -> khong gap hop thoai', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { trustfast: true, nocheckwarn: true })
    const uc = await login(ctx)
    const r = await run(ctx, JOB(f, { uc, thumbnail: null, privacy: 'private' })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(r.id, u.id)
    assert.equal(ctx.mock.events.filter((e) => e.type === 'trust-shown').length, 0, 'khong chon file qua som')
    const [c] = ctx.mock.events.filter((e) => e.type === 'file-chosen')
    assert(c.viaButton, 'chon file bang nut "Chọn tệp" nhu nguoi that')
    assert(c.ms >= 2000, `doi Studio tai xong hop thoai (${c.ms} ms)`)
    assert.doesNotMatch(ctx.logs.join('\n'), /KHÔNG được vẽ/)
  }],

  ['Studio tieng Anh: van "You\'re all set ... refresh" sau 3 lan lam moi -> dung, bao ro, khong noi ban nhap', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { trust: 4, en: true })
    const uc = await login(ctx)
    await assert.rejects(run(ctx, JOB(f, { uc, thumbnail: null })).p, (e) => {
      assert.match(e.message, /sau 3 lần làm mới Studio/)
      assert.doesNotMatch(e.message, /bản nháp/)
      return true
    })
    assert.equal(ctx.mock.events.filter((e) => e.type === 'trust-closed').length, 3)
    assert(ctx.mock.hits.some((h) => /^GET \/yt\/features/.test(h)), 'lan 3: mo trang Tinh nang cua kenh')
    assert.equal((await uploads(ctx.mock)).length, 0)
  }],

  ['Google doi xac minh danh tinh (Viet / Anh) -> dung voi loi ro rang, khong bam gi trong hop thoai xac minh', async (ctx) => {
    const f = files(ctx.tmp)
    for (const en of [false, true]) {
      await flags(ctx, { verify: true, en })
      const uc = await login(ctx)
      await assert.rejects(run(ctx, JOB(f, { uc, thumbnail: null })).p, (e) => {
        assert.match(e.message, /xác minh danh tính/)
        assert.match(e.message, /trang Tài khoản/)
        assert.match(e.message, /Tool không tự xác minh/)
        assert.doesNotMatch(e.message, /bản nháp/)
        return true
      })
      assert(ctx.mock.events.some((e) => e.type === 'verify-shown'))
      assert(!ctx.mock.events.some((e) => e.type === 'verify-clicked'), 'khong bam nut nao cua hop thoai xac minh')
      assert.equal((await uploads(ctx.mock)).length, 0)
    }
  }],

  ['Cong khai + "Dat o che do Cong chieu ngay"', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true })
    const r = await run(ctx, JOB(f, { thumbnail: null, privacy: 'public', premiere: true })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.premiere, u.schedulePremiere], ['PUBLIC', true, false])
    assert.deepEqual([r.visibility, r.premiere], ['public', true])
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['Studio tieng Anh: Khong cong khai (Cong chieu chi co o Cong khai -> bo qua + canh bao)', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, en: true })
    const r = await run(ctx, JOB(f, { thumbnail: null, privacy: 'unlisted', premiere: true })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.premiere, u.lang], ['UNLISTED', false, 'en'])
    assert.deepEqual([r.visibility, r.premiere], ['unlisted', false])
    assert.match(r.warnings.join('\n'), /chỉ dùng được với chế độ Công khai/)
  }],

  ['len lich + "Dat lam video Cong chieu": o ngay khong nhan chu go -> bam lich (thang sau), o gio chon trong danh sach moc 15 phut', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, notypedate: true, timepick: true })
    const at = inDays(40, 21, 15)
    const r = await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString(), schedulePremiere: true })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'SCHEDULE')
    assert.equal(u.scheduleDate, `${at.getDate()} thg ${at.getMonth() + 1}, ${at.getFullYear()}`)
    assert.equal(u.scheduleTime, '21:15')
    assert.equal(u.schedulePremiere, true)
    assert(ctx.mock.events.some((e) => e.type === 'calendar-day' && e.date === `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`), 'bam ngay trong lich')
    assert(ctx.mock.events.some((e) => e.type === 'time-picked' && e.time === '21:15'), 'chon gio trong danh sach')
    assert(!ctx.mock.events.some((e) => e.type === 'timezone-clicked'), 'khong doi mui gio')
    assert.deepEqual([r.visibility, r.premiere, r.schedule], ['schedule', true, at.toISOString()])
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['len lich khi Studio chua kiem tra xong: hop thoai "Chung toi van dang kiem tra..." chi co [Da hieu] -> bam roi moi luu', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { checkinfo: true })
    const at = inDays(1, 8, 0)
    const r = await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString(), schedulePremiere: true })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.anyway, u.schedulePremiere], ['SCHEDULE', true, true])
    assert(ctx.mock.events.some((e) => e.type === 'checks-info'), 'co hop thoai [Da hieu]')
    assert(!ctx.mock.events.some((e) => e.type === 'checks-warning'), 'khong phai hop thoai Van xuat ban')
    assert.match(ctx.logs.join('\n'), /bấm "Đã hiểu"/)
    assert.deepEqual([r.visibility, r.schedule], ['schedule', at.toISOString()])
    assert.deepEqual(r.warnings, [], ctx.logs.join('\n'))
  }],

  ['Studio tieng Anh: len lich bang lich + danh sach gio (9:45 PM), kenh khong co Cong chieu -> canh bao, van len lich', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, notypedate: true, timepick: true, nopremiere: true, en: true })
    const at = inDays(5, 21, 40) // lam tron len 21:45
    const r = await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString(), schedulePremiere: true })).p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'SCHEDULE')
    assert.equal(u.scheduleDate, `${MONTHS[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`)
    assert.equal(u.scheduleTime, '9:45 PM')
    assert.equal(u.schedulePremiere, false)
    assert.equal(r.premiere, false)
    assert.match(r.warnings.join('\n'), /Chưa đặt được "Đặt làm video Công chiếu": không thấy ô này/)
  }],
  ['len lich: "Da tai duoc 100%" chua phai xong -> cho "Da hoan tat qua trinh tai len" roi moi bam Len lich (loi treo 100% ban 0.6.0)', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { checkinfo: true, finishing: 20000 })
    const at = inDays(1, 9, 0)
    const r = await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString() }))
    const res = await r.p
    const [u] = await uploads(ctx.mock)
    assert.equal(u.visibility, 'SCHEDULE')
    assert(ctx.mock.events.some((e) => e.type === 'upload-100'), 'co giai doan 100%')
    assert.notEqual(u.earlyDone, true, 'bam Len lich khi YouTube chua xac nhan tai len xong')
    assert.match(ctx.logs.join('\n'), /chờ YouTube xác nhận/)
    assert.equal(r.progress[r.progress.length - 1], 100)
    assert(!r.progress.slice(0, -1).includes(100), 'chua bao 100% khi con dang gui phan cuoi')
    assert.equal(res.schedule, at.toISOString())
  }],

  ['len lich: o gio nam trong form (Enter = gui form = tai lai trang); danh sach gio hien cham -> khong bam Enter, van dung gio', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, formnav: true, timeslow: true })
    const at = inDays(2, 14, 30)
    const r = await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString() })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.scheduleTime], ['SCHEDULE', '14:30'])
    assert(!ctx.mock.events.some((e) => e.type === 'time-form-submit' && !e.prevented), 'form o gio da bi gui (trang tai lai)')
    assert.equal(r.schedule, at.toISOString())
  }],

  ['len lich: o gio khong hien danh sach -> Tab (khong Enter) de Studio nhan gio da go', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, formnav: true, timenolist: true })
    const at = inDays(3, 7, 15)
    await run(ctx, JOB(f, { thumbnail: null, publishAt: at.toISOString() })).p
    const [u] = await uploads(ctx.mock)
    assert.deepEqual([u.visibility, u.scheduleTime], ['SCHEDULE', '07:15'])
    assert(!ctx.mock.events.some((e) => e.type === 'time-form-submit' && !e.prevented))
  }],

  ['dang tai len: trang Studio tu chuyen trang / gui form -> bi chan, video van tai xong', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, slow: true, formnav: true })
    let poked = false
    const r = run(ctx, JOB(f, { thumbnail: null }), {
      onStep: (s) => {
        if (s !== 'wait' || poked) return
        poked = true
        // gia lap Enter trong o gio / script cua trang: gui form khong action + doi location
        ctx.page.eval(() => {
          const f = document.createElement('form'); f.appendChild(document.createElement('input')); document.body.appendChild(f); f.requestSubmit()
          setTimeout(() => { location.href = location.pathname + '?roi-trang=1' }, 300)
        }).catch(() => {})
      },
    })
    const res = await r.p
    assert(poked, 'da toi buoc cho tai len')
    const [u] = await uploads(ctx.mock)
    assert.equal(u.id, res.id)
    assert.match(ctx.logs.join('\n'), /đã chặn để không mất video/)
  }],

  ['hop thoai tai len bien mat giua chung (trang bi tai lai) -> bao ro, khong doi nut Luu 20 giay', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { nocheckwarn: true, slow: true })
    let poked = 0
    const r = run(ctx, JOB(f, { thumbnail: null }), {
      onStep: (s) => {
        if (s !== 'wait' || poked) return
        poked = Date.now()
        ctx.page.eval(() => { const d = document.querySelector('ytcp-uploads-dialog'); if (d) d.remove() }).catch(() => {})
      },
    })
    await assert.rejects(r.p, /Hộp thoại tải lên của Studio đã biến mất/)
    assert(poked && Date.now() - poked < 10000, 'bao loi nhanh')
  }],

  ['loi: gioi han tai len hang ngay -> nem loi ro rang, luu anh trang', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { limit: true })
    const before = shots().length
    await assert.rejects(run(ctx, JOB(f)).p, /YouTube báo: Đã đạt đến giới hạn tải lên hằng ngày/)
    assert.equal((await uploads(ctx.mock)).length, 0)
    assert(shots().length > before, 'co anh trang luc loi')
  }],

  ['loi: tai len hong giua chung -> khong bam Luu', async (ctx) => {
    const f = files(ctx.tmp)
    await flags(ctx, { failmid: true, slow: true })
    await assert.rejects(run(ctx, JOB(f, { thumbnail: null, tags: [] })).p, /YouTube báo: Tải lên không thành công.*bản nháp/)
    assert.equal((await uploads(ctx.mock)).length, 0)
  }],

  ['loi: khong thay file video', async (ctx) => {
    await assert.rejects(run(ctx, { uc: UC, file: path.join(ctx.tmp, 'khong-co.mp4'), title: 'x' }).p, /Không thấy file video khong-co\.mp4/)
  }],
]
