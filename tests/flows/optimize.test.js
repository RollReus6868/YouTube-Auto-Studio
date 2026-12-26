// Bai kiem cho src/flows/optimize.js tren trang gia tests/mock-yt/optimize
const assert = require('assert')
const { listVideos, optimizeVideo, inspectVideo, commentAndPin } = require('../../src/flows/optimize')
const { defaultTemplate, afterUploadTemplate } = require('../../src/optimize-template')

const UC = 'UC6roez1tiwHbdhvLWBvLRmQ'
const VID = 'vyiSqHByq24'
const TITLE = 'The Cost of Being Chosen by God - Matthew 22 Explained'
const NOW = new Date(2026, 9, 26, 21, 9)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const events = async (mock, type) => { await sleep(300); return mock.events.filter((e) => e.type === type) }
const CH = { name: 'Dark Bible Study', handle: '@DarkBibleStudy999', ucId: UC }
const fs = require('fs')
// dat tinh huong cho trang xem video gia (localStorage, giu qua tai lai trang)
const flags = async (page, urls, f) => {
  await page.goto(`${urls.youtube}/watch?v=${VID}`)
  await page.eval((f) => { for (const [k, v] of Object.entries(f)) localStorage.setItem(k, JSON.stringify(v)) }, f)
}
const KEEP = { playlists: [], playlistAuto: 0, paidPromotion: 'keep', ai: 'keep', tagsMode: 'keep', extraTags: [], location: '', recordingDate: 'keep', remix: 'keep', endScreen: 'keep', category: 'keep', language: '', comments: 'keep', license: 'keep', embeddable: 'keep', like: false, description: '', comment: '', pin: false }

module.exports = [
  ['doc danh sach video (2 trang)', async ({ page, urls }) => {
    await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
    await page.eval(() => localStorage.setItem('opt-pp', '5'))
    const list = await listVideos(page, UC, { urls })
    assert.equal(list.length, 7)
    assert.deepEqual(list[1], { id: VID, title: TITLE, visibility: 'Công khai', date: '25 thg 10, 2026', dateNote: 'Đã phát hành lần…', views: '30', comments: '0' })
    assert.equal(list[0].visibility, 'Đang công chiếu')
    assert.equal(list[6].id, 'HonorPar001', 'doc ca trang 2')
  }],

  ['trang Noi dung kieu moi (tong quan): bam "Xem tất cả" o hang Video roi doc', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
    await page.eval(() => localStorage.setItem('opt-overview', 'true'))
    try {
      const list = await listVideos(page, UC, { urls, limit: 3 })
      assert.deepEqual(list.map((v) => v.id), ['Prem0000001', VID, 'LostTribe01'])
      assert.deepEqual((await events(mock, 'seeall')).map((e) => e.shelf), ['videos'], 'bam dung nut cua hang Video, khong bam hang Bai dang')
    } finally { await page.eval(() => localStorage.removeItem('opt-overview')) }
  }],

  ['trang bang video kieu moi (tieu de "← Video", khong co "Nội dung của kênh"): van doc duoc', async ({ page, urls }) => {
    await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
    await page.eval(() => localStorage.setItem('opt-videohead', 'true'))
    try {
      page.timeout = 5000
      const list = await listVideos(page, UC, { urls, limit: 2 })
      assert.deepEqual(list.map((v) => v.id), ['Prem0000001', VID])
    } finally { await page.eval(() => localStorage.removeItem('opt-videohead')) }
  }],

  ['chi doc N video moi nhat (limit)', async ({ page, urls }) => {
    await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
    await page.eval(() => localStorage.setItem('opt-pp', '2'))
    const list = await listVideos(page, UC, { urls, limit: 3 })
    assert.equal(list.length, 3)
    assert.equal(list[1].id, VID)
  }],

  ['chon so video quet: qua nhieu trang, toi da bang so video co trong kenh', async ({ page, urls }) => {
    await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
    await page.eval(() => localStorage.setItem('opt-pp', '3'))
    const five = await listVideos(page, UC, { urls, limit: 5 })
    assert.deepEqual(five.map((v) => v.id), ['Prem0000001', VID, 'LostTribe01', 'NeverProp01', 'Maccabee001'], 'doc sang trang 2, dung 5')
    const all = await listVideos(page, UC, { urls, limit: 50, maxPages: 10 })
    assert.equal(all.length, 7, 'kenh chi co 7 video')
    assert.equal(all[6].id, 'HonorPar001', 'doc ca trang 3')
    await page.eval(() => localStorage.removeItem('opt-pp'))
  }],

  ['mo ta: video chua co thi dien, da co thi giu nguyen', async ({ page, urls, mock }) => {
    const tpl = { ...KEEP, description: '{tieu_de}\nKênh {ten_kenh}: {link}' }
    const r = await optimizeVideo(page, 'NoDescVid01', tpl, { urls, now: NOW, channelName: 'Dark Bible Study' })
    assert.deepEqual([r.changed, r.saved], [['description'], true])
    const [save] = await events(mock, 'save')
    assert.equal(save.data.desc, 'Video NoDescVid01\nKênh Dark Bible Study: https://youtu.be/NoDescVid01')
    mock.events.length = 0
    const again = await optimizeVideo(page, 'NoDescVid01', tpl, { urls, now: NOW, channelName: 'Dark Bible Study' })
    assert.deepEqual([again.changed, again.saved], [[], false], 'da co mo ta (lan truoc dien) -> giu nguyen')
    const keep = await optimizeVideo(page, VID, tpl, { urls, now: NOW })
    assert.deepEqual([keep.changed, keep.saved], [[], false])
    assert.deepEqual(await events(mock, 'save'), [])
    assert.match(await page.text({ selector: '#description-textarea #textbox' }), /In this episode of Dark Bible Study/)
  }],

  ['toi uu day du theo mau mac dinh (giong video quay)', async ({ page, urls, mock }) => {
    const steps = []
    const r = await optimizeVideo(page, VID, { ...defaultTemplate(), playlists: ['Dark Bible Study'] }, { urls, now: NOW, onStep: (s) => steps.push(s) })
    assert.equal(r.title, TITLE)
    assert.equal(r.saved, true)
    assert.deepEqual(r.warnings, [])
    assert.deepEqual(r.changed, ['playlists', 'paidPromotion', 'ai', 'tags', 'recordingDate', 'location', 'remix', 'endScreen'])
    const [save] = await events(mock, 'save')
    const d = save.data
    assert.deepEqual(d.playlists, ['PLa', 'PLb', 'PLc'], 'tich ca 2 danh sach trung ten (1 Podcast) + tu chon 3 danh sach dau (PLc), khong tich "Sermons"')
    assert.equal(d.paid, 'Không, video của tôi không chứa nội dung được trả tiền để quảng cáo')
    assert.equal(d.ai, 'Có')
    assert.deepEqual(d.tags, ['Dark Bible Study', TITLE])
    assert.equal(d.recDate, '26 thg 10, 2026')
    assert.equal(d.location, 'United States')
    assert.equal(d.remix, 'Không cho phép phối lại')
    assert.deepEqual([d.category, d.comments, d.language, d.license, d.embed], ['Mọi người và blog', 'Bật', 'Tiếng Anh (Hoa Kỳ)', 'Giấy phép chuẩn của YouTube', true], 'muc giu nguyen khong doi')
    const [es] = await events(mock, 'endscreen')
    assert.equal(es.tile, 'Lấy màn hình kết thúc của video gần đây nhất')
    assert(steps.includes('Danh sách phát') && steps.includes('Lưu'))
    // chay lai: moi muc da dung -> khong bam gi, nut Luu van khoa, khong luu lai
    mock.events.length = 0
    const again = await optimizeVideo(page, VID, { ...defaultTemplate(), playlists: ['Dark Bible Study'] }, { urls, now: NOW })
    assert.deepEqual([again.changed, again.saved], [[], false])
    assert.deepEqual(again.warnings, [], 'video da co man hinh ket thuc: coi nhu xong, khong canh bao')
    assert.deepEqual(await events(mock, 'save'), [])
  }],

  ['mot muc loi (khong thay muc AI) va vi tri khong co goi y: bao canh bao, cac muc khac van luu', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/video/${VID}/edit`)
    await page.eval(() => localStorage.setItem('opt-noai', '1'))
    page.timeout = 3000
    const r = await optimizeVideo(page, VID, { ...defaultTemplate(), location: 'Atlantis' }, { urls, now: NOW })
    await page.eval(() => localStorage.removeItem('opt-noai'))
    assert.equal(r.saved, true)
    assert.deepEqual(r.changed, ['playlists', 'paidPromotion', 'tags', 'recordingDate', 'remix', 'endScreen'])
    assert.match(r.warnings.join('\n'), /Bỏ qua mục "Sử dụng AI": Quá 3 giây vẫn chưa thấy mục "Sử dụng AI"/)
    assert.match(r.warnings.join('\n'), /Không thấy "Atlantis" trong gợi ý vị trí, giữ nguyên vị trí/)
    const [save] = await events(mock, 'save')
    assert.equal(save.data.remix, 'Không cho phép phối lại')
    assert.equal(save.data.location, '', 'vi tri cu (trong) duoc giu')
    assert.equal(await page.value({ selector: '#location input' }), '', 'chu "Atlantis" khong con trong o')
  }],

  ['ngay quay: Studio khong nhan ngay go vao o -> chon tren lich (lui thang)', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/video/${VID}/edit`)
    await page.eval(() => localStorage.setItem('opt-quirks', JSON.stringify({ dateTyping: false })))
    try {
      const r = await optimizeVideo(page, VID, { ...KEEP, recordingDate: 'publish' }, { urls, now: NOW, video: { date: '3 thg 7, 2026' } })
      assert.deepEqual([r.changed, r.warnings], [['recordingDate'], []])
      const [save] = await events(mock, 'save')
      assert.equal(save.data.recDate, '3 thg 7, 2026')
    } finally { await page.eval(() => localStorage.removeItem('opt-quirks')) }
  }],

  ['ep cac muc khac theo mau (ngon ngu, danh muc, binh luan, nhung, ngay dang)', async ({ page, urls, mock }) => {
    const tpl = { ...KEEP, language: 'Tiếng Việt', category: '27', comments: 'off', embeddable: 'no', license: 'creativeCommon', recordingDate: 'publish', playlists: ['Không Có Thật'], tagsMode: 'title', extraTags: ['bible study'] }
    const r = await optimizeVideo(page, VID, tpl, { urls, now: NOW, video: { date: '25 thg 10, 2026' } })
    const [save] = await events(mock, 'save')
    const d = save.data
    assert.deepEqual([d.language, d.titleLanguage, d.category, d.comments, d.embed, d.recDate], ['Tiếng Việt', 'Tiếng Việt', 'Giáo dục', 'Tắt', false, '25 thg 10, 2026'])
    assert.deepEqual(d.tags, ['Dark Bible Study', TITLE, 'bible study'])
    assert.equal(d.license, 'Giấy phép chuẩn của YouTube', 'giay phep bi khoa -> giu nguyen')
    assert.deepEqual(d.playlists, [])
    assert.equal(r.warnings.length, 2)
    assert.match(r.warnings.join('\n'), /Không thấy danh sách phát "Không Có Thật"/)
    assert.match(r.warnings.join('\n'), /Giấy phép bị khóa/)
    assert.deepEqual(await events(mock, 'endscreen'), [], 'man hinh ket thuc = giu nguyen')
  }],

  ['"Hiện thêm" bam lan dau bi mat: bam lai roi moi toi uu', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/video/${VID}/edit`)
    await page.eval(() => localStorage.setItem('opt-moreflaky', 'true'))
    try {
      const r = await optimizeVideo(page, VID, { ...KEEP, remix: 'none' }, { urls, now: NOW })
      assert.deepEqual([r.changed, r.warnings], [['remix'], []])
      const [save] = await events(mock, 'save')
      assert.equal(save.data.remix, 'Không cho phép phối lại')
    } finally { await page.eval(() => localStorage.removeItem('opt-moreflaky')) }
  }],

  ['Studio tieng Anh: van mo "Show more" va toi uu, ngay quay viet kieu tieng Anh', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/video/${VID}/edit`)
    await page.eval(() => localStorage.setItem('opt-english', 'true'))
    try {
      const logs = []
      const r = await optimizeVideo(page, VID, { ...KEEP, remix: 'none', recordingDate: 'today' }, { urls, now: NOW, log: (l, m) => logs.push(`${l} ${m}`) })
      assert.deepEqual([r.changed, r.warnings], [['recordingDate', 'remix'], []], logs.join('\n'))
      assert(logs.some((l) => /đang dùng tiếng Anh/.test(l)))
      const [save] = await events(mock, 'save')
      assert.equal(save.data.remix, 'Không cho phép phối lại')
      const i = await inspectVideo(page, VID, defaultTemplate(), { urls, now: NOW })
      assert.deepEqual(i.notes, [])
    } finally { await page.eval(() => localStorage.removeItem('opt-english')) }
  }],

  ['mau "giu nguyen" het: khong dung vao muc nao', async ({ page, urls, mock }) => {
    const r = await optimizeVideo(page, VID, KEEP, { urls, now: NOW })
    assert.deepEqual([r.changed, r.saved, r.warnings], [[], false, []])
    assert.deepEqual(await events(mock, 'save'), [])
    assert.deepEqual(await events(mock, 'endscreen'), [])
    assert.equal(await page.text({ selector: '#pl-trigger .dropdown-trigger-text' }), 'Chọn')
    assert.equal(await page.count({ selector: '#recorded-date' }), 0, 'mau khong co muc nang cao -> khong mo "Hiện thêm"')
  }],

  ['thich + binh luan + ghim, kiem lai sau khi tai lai trang; chay lai khong dang lai', async ({ page, urls, mock }) => {
    const logs = []
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.posted, r.commented, r.pinned, r.warnings, r.blocker], [true, true, true, true, [], ''], logs.join('\n'))
    assert.deepEqual((await events(mock, 'comment')).map((e) => [e.text, e.author]), [[TITLE, CH.handle]])
    assert.equal((await events(mock, 'pin')).length, 1)
    assert.deepEqual((await events(mock, 'like')).map((e) => e.liked), [true])
    // cua so an van "hien" voi trang (backgroundThrottling: false) -> IntersectionObserver tai binh luan
    assert.equal(await page.eval(() => document.visibilityState), 'visible')
    assert(logs.some((l) => /Ô bình luận trên YouTube đang dùng kênh "Dark Bible Study"/.test(l)), logs.join('\n'))
    assert(logs.some((l) => /^ok Trang xem video \(đã kiểm lại\): thích ✓, bình luận ✓, ghim ✓/.test(l)), logs.join('\n'))
    assert(await page.has('Đã ghim bởi @DarkBibleStudy999'), 'trang da tai lai, binh luan ghim o dau')
    mock.events.length = 0
    const again = await commentAndPin(page, VID, TITLE, { urls, channel: CH })
    assert.deepEqual([again.liked, again.posted, again.commented, again.pinned, again.warnings], [true, false, true, true, []])
    assert.deepEqual([await events(mock, 'comment'), await events(mock, 'pin'), await events(mock, 'like')], [[], [], []], 'khong binh luan, ghim, bam thich lai')
  }],

  ['trang xem video chi tai binh luan khi cua so chay ngam duoc hien (Windows): hien trong luc lam roi an lai', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-needshow': true, 'opt-shown': false })
    const calls = []
    page.show = async () => {
      calls.push('show')
      await page.eval(() => localStorage.setItem('opt-shown', 'true'))
      return async () => { calls.push('hide'); await page.eval(() => localStorage.setItem('opt-shown', 'false')) }
    }
    try {
      const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, like: false, pin: false })
      assert.deepEqual([r.posted, r.commented, r.warnings], [true, true, []])
      assert.deepEqual(calls, ['show', 'hide'])
      assert.equal((await events(mock, 'comment')).length, 1)
    } finally {
      page.show = null
      await flags(page, urls, { 'opt-needshow': false })
    }
  }],

  ['binh luan cua kenh nam sau: cuon tai them, "Hàng đầu" thieu thi doi sang "Mới nhất"', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-topcap': 3 })
    const logs = []
    // chi co ten kenh (khong co @handle): nhan ra binh luan cua chu kenh nho huy hieu chu kenh
    const r = await commentAndPin(page, VID, 'Cảm ơn mọi người đã xem!', { urls, like: false, pin: false, channel: { name: CH.name }, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.posted, r.commented, r.pinned, r.warnings], [true, true, false, []], logs.join('\n'))
    assert(logs.some((l) => /chuyển sang "Mới nhất"/.test(l)), logs.join('\n'))
    mock.events.length = 0
    await flags(page, urls, { 'opt-topcap': 0 })
    const again = await commentAndPin(page, VID, 'Cảm ơn mọi người đã xem!', { urls, like: false, pin: false, channel: CH })
    assert.deepEqual([again.posted, again.commented], [false, true], 'tim thay sau khi cuon (luot thu 8), khong dang lai')
    assert.deepEqual(await events(mock, 'comment'), [])
  }],

  ['chua dang nhap youtube.com: bao ro, khong lam gi', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-signedout': true })
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.blocker], [false, false, false, 'signedOut'])
    assert.match(r.warnings[0], /chưa đăng nhập/)
    assert.equal(r.shots.length, 1)
    assert(fs.existsSync(`${r.shots[0]}.png`) && fs.existsSync(`${r.shots[0]}.html`))
    assert.deepEqual([await events(mock, 'like'), await events(mock, 'comment')], [[], []])
  }],

  ['binh luan bi tat: van thich, bao "bị tắt", khong bao thanh cong', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-cmtoff': true })
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.blocker], [true, false, false, 'commentsOff'])
    assert.match(r.warnings.join('\n'), /Tính năng bình luận đã bị tắt/)
    assert.deepEqual(await events(mock, 'comment'), [])
  }],

  ['youtube.com dang dung kenh khac: khong thich / binh luan; khong biet ten kenh thi kiem tac gia', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-as': { name: 'Kênh Phụ', handle: '@KenhPhu' } })
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.blocker], [false, false, false, 'wrongChannel'])
    assert.match(r.warnings[0], /Đang bình luận bằng kênh "Kênh Phụ", không phải kênh "Dark Bible Study"/)
    assert.deepEqual([await events(mock, 'like'), await events(mock, 'comment')], [[], []])
    // chi biet @handle: binh luan dang len duoi ten kenh khac -> khong tinh la da binh luan
    const r2 = await commentAndPin(page, VID, TITLE, { urls, like: false, channel: { handle: CH.handle } })
    assert.deepEqual([r2.posted, r2.commented, r2.pinned], [false, false, false])
    assert.match(r2.warnings[0], /Bình luận hiện dưới tên "@kenhphu", không phải kênh "@DarkBibleStudy999"/)
  }],

  // kenh khong ghim duoc (that/en-xem-ghim.html: bam "Pin" + xac nhan nhung huy hieu van rong): thu lai 1 lan sau khi tai lai,
  // van khong an -> cannotPin (video van tinh la xong, ghi chu "đã ... bình luận - chưa ghim"), khong canh bao
  ['ghim khong an (huy hieu van rong): thu lai 1 lan, roi coi la kenh khong ghim duoc', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-pinfail': 'silent' })
    const logs = []
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.cannotPin, r.pinNote, r.warnings], [true, true, false, true, 'đã thích và bình luận - chưa ghim', []], logs.join('\n'))
    assert.equal((await events(mock, 'pin')).length, 2, 'ghim 2 lan (lan 2 tren trang vua tai lai)')
    assert(logs.some((l) => /^ok Trang xem video \(đã kiểm lại\): thích ✓, bình luận ✓, ghim ✗ \(kênh không ghim được\)/.test(l)), logs.join('\n'))
  }],

  // Yeu cau 14/11/2026: video da toi uu tay - kenh da ghim san mot binh luan cua minh (khac chu mau) -> giu nguyen
  ['kenh da ghim san binh luan cua minh (lam tay): khong binh luan / ghim them, van thich', async ({ page, urls, mock }) => {
    const seed = [{ cid: 'mine0', author: CH.handle, text: 'Bình luận tôi tự viết và ghim', t: Date.now() - 3600e3, likes: 2, pinned: true, creator: true },
      { cid: 'v1', author: '@nguoixem1', text: 'Amen', t: Date.now() - 7200e3, likes: 5, pinned: false, creator: false }]
    await flags(page, urls, { [`opt-comments-${VID}`]: seed })
    const logs = []
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.kept, r.warnings], [true, true, true, true, []], logs.join('\n'))
    assert.deepEqual([await events(mock, 'comment'), await events(mock, 'pin')], [[], []], 'khong dang / ghim them')
    assert(logs.some((l) => /giữ nguyên, không bình luận \/ ghim thêm/.test(l)), logs.join('\n'))
  }],

  // Yeu cau 14/11/2026: bam Ghim ma YouTube bao can xac minh -> bo qua buoc ghim cua video nay, KHONG thu ghim lai
  // (0.7.3: cho ~40 giay roi tai lai trang ghim lan nua, cung bao "khong thay huy hieu")
  ['bam Ghim -> hop thoai "Channel owner needs to verify": dong hop thoai, bo qua ghim, khong thu lai', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-pinfail': 'verify' })
    const logs = []
    const t0 = Date.now()
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.cannotPin, r.warnings], [true, true, false, true, []], logs.join('\n'))
    assert.equal(r.pinNote, 'đã thích và bình luận - chưa ghim (YouTube cần xác minh kênh để ghim)')
    assert.equal((await events(mock, 'pinverify')).length, 1, 'chi bam Ghim 1 lan')
    assert.equal((await events(mock, 'pin')).length, 0)
    assert(logs.some((l) => /^warn Không ghim được bình luận: YouTube yêu cầu xác minh kênh .*Channel owner needs to verify/.test(l)), logs.join('\n'))
    assert(!logs.some((l) => /Ghim lại bình luận/.test(l)), logs.join('\n'))
    assert(Date.now() - t0 < 40000, `nhanh (${Date.now() - t0} ms)`)
    assert.equal(await page.eval(() => !!document.querySelector('ytw-feature-enablement-info-renderer')), false, 'da dong hop thoai')
  }],

  ['ghim chi hien tren trang, tai lai thi mat: pinned=false, kenh khong ghim duoc', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-pinfail': 'local' })
    const r = await commentAndPin(page, VID, TITLE, { urls, like: false, channel: CH })
    assert.deepEqual([r.commented, r.pinned, r.cannotPin, r.pinNote, r.warnings], [true, false, true, 'đã bình luận - chưa ghim', []])
    assert.equal((await events(mock, 'pin')).length, 2)
  }],

  ['thich khong duoc luu (tai lai thi mat): liked=false', async ({ page, urls }) => {
    await flags(page, urls, { 'opt-likefail': true })
    const r = await commentAndPin(page, VID, '', { urls, channel: CH })
    assert.deepEqual([r.liked, r.commented], [false, false])
    assert.match(r.warnings.join('\n'), /Sau khi tải lại trang, video chưa được thích/)
  }],

  ['chu kenh xem video cua minh: nut "Thích" / "Bỏ thích" (giong that/xem-da-ghim.html)', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-ownerlike': true })
    const logs = []
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.warnings], [true, true, true, []], logs.join('\n'))
    assert.deepEqual((await events(mock, 'like')).map((e) => e.liked), [true])
    assert.equal(await page.eval(() => document.querySelector('#like').getAttribute('aria-label')), 'Bỏ thích')
  }],

  ['khong thay nut Thich: van binh luan + ghim, bao chua thich', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-nolike': true })
    const logs = []
    const r = await commentAndPin(page, VID, TITLE, { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned], [false, true, true], logs.join('\n'))
    assert.match(r.warnings.join('\n'), /Chưa thích được video: Không thấy nút "Thích"/)
    assert.equal((await events(mock, 'comment')).length, 1)
  }],

  ['binh luan bi giu lai (chi hien tren trang): commented=false', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-cmtlocal': true })
    const r = await commentAndPin(page, VID, `${TITLE}\nXem lại: https://youtu.be/${VID}`, { urls, like: false, channel: CH })
    assert.deepEqual([r.posted, r.commented, r.pinned], [true, false, false])
    assert.match(r.warnings.join('\n'), /tải lại trang thì không thấy nữa/)
    assert.equal((await events(mock, 'comment')).length, 1)
  }],

  ['menu khong co "Ghim" -> kenh khong ghim duoc (khong canh bao, khong thu lai); lan sau chi ghim', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-nopin': true })
    const text = `${TITLE}\nXem lại: https://youtu.be/${VID}`
    const logs = []
    const r = await commentAndPin(page, VID, text, { urls, like: false, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.commented, r.pinned, r.cannotPin, r.warnings], [false, true, false, true, []], logs.join('\n'))
    assert.match(logs.join('\n'), /menu của bình luận không có "Ghim"/)
    assert(!logs.some((l) => /Ghim lại bình luận/.test(l)), 'menu khong co Ghim thi khong thu lai')
    assert.deepEqual(await events(mock, 'like'), [])
    assert.equal((await events(mock, 'comment')).length, 1)
    mock.events.length = 0
    await page.eval(() => localStorage.removeItem('opt-nopin'))
    const again = await commentAndPin(page, VID, text, { urls, like: false, channel: CH })
    assert.deepEqual([again.posted, again.commented, again.pinned, again.warnings], [false, true, true, []])
    assert.deepEqual(await events(mock, 'comment'), [])
    assert.equal((await events(mock, 'pin')).length, 1)
  }],

  ['video chua co binh luan nao: dang + ghim, khong doi sap xep', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-comments-NoDescVid01': [] })
    const logs = []
    const t0 = Date.now()
    const r = await commentAndPin(page, 'NoDescVid01', 'Bình luận đầu tiên', { urls, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.liked, r.posted, r.commented, r.pinned, r.warnings], [true, true, true, true, []], logs.join('\n'))
    assert(!logs.some((l) => /Mới nhất/.test(l)), 'khong co binh luan thi khong doi sap xep')
    assert(Date.now() - t0 < 30000, `qua lau: ${Date.now() - t0} ms`)
    assert.equal((await events(mock, 'pin')).length, 1)
  }],

  // that/vi-xem-chat-replay.html (KRYTYU9OCXs): binh luan da tai nhung menu "Sắp xếp theo" khong doi duoc sang "Mới nhất"
  // -> truoc day commentAndPin nem loi; nay chi ghi nhat ky, tim trong "Hàng đầu" roi dang binh luan
  ['menu sap xep khong doi duoc sang "Mới nhất": khong lam hong viec binh luan', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-topcap': 3, 'opt-sortbroken': true })
    const logs = []
    try {
      page.timeout = 4000
      const r = await commentAndPin(page, VID, 'Bình luận khi menu sắp xếp hỏng', { urls, like: false, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
      assert.deepEqual([r.posted, r.commented, r.pinned, r.warnings], [true, true, true, []], logs.join('\n'))
      assert(logs.some((l) => /^warn Không chuyển được sang "Mới nhất"/.test(l)), logs.join('\n'))
      assert.equal((await events(mock, 'comment')).length, 1)
    } finally { await flags(page, urls, { 'opt-topcap': 0, 'opt-sortbroken': false }) }
  }],

  ['da tai het binh luan (so tren tieu de = so luot): khong doi sang "Mới nhất"', async ({ page, urls }) => {
    await flags(page, urls, { 'opt-comments-LostTribe01': [{ cid: 'x1', author: '@nguoixem1', text: 'Hay quá', t: Date.now() - 86400e3, likes: 2, pinned: false, creator: false }], 'opt-sortbroken': true })
    const logs = []
    try {
      const r = await commentAndPin(page, 'LostTribe01', 'Cảm ơn bạn', { urls, like: false, pin: false, channel: CH, log: (l, m) => logs.push(`${l} ${m}`) })
      assert.deepEqual([r.posted, r.commented, r.warnings], [true, true, []], logs.join('\n'))
      assert(!logs.some((l) => /Mới nhất/.test(l)), logs.join('\n'))
    } finally { await flags(page, urls, { 'opt-sortbroken': false }) }
  }],

  ['khong ghim khi tat; binh luan rong thi chi thich', async ({ page, urls, mock }) => {
    const r = await commentAndPin(page, VID, 'Cảm ơn mọi người đã xem!', { urls, pin: false, channel: CH })
    assert.deepEqual([r.commented, r.pinned, r.warnings], [true, false, []])
    assert.deepEqual(await events(mock, 'pin'), [])
    mock.events.length = 0
    const only = await commentAndPin(page, 'LostTribe01', '', { urls, channel: CH })
    assert.deepEqual([only.liked, only.commented, only.warnings], [true, false, []])
    assert.deepEqual(await events(mock, 'comment'), [])
  }],
]

// Tinh nang (src/features/optimize.js) voi ctx gia: withChannel chay ngay tren page cua bai kiem.
module.exports.push(['tinh nang: quet, toi uu da chon, nho video da toi uu', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const fs = require('fs')
  const logs = []
  let saved = {}
  const state = { f: {} }
  const ctx = {
    state, push: () => {}, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls,
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }], find: (k) => (k === UC ? { key: UC, ucId: UC, name: 'Dark Bible Study' } : null) },
    withChannel: async (key, fn) => fn(page),
  }
  const f = require('../../src/features/optimize')(ctx)
  f.start()
  const S = state.f.optimize
  assert.equal(S.channelKey, UC)
  f.commands.optimize_template_save({ channelKey: UC, template: { ...defaultTemplate(), playlists: ['Dark Bible Study'], comment: '{tieu_de} | {ten_kenh}' } })
  assert.deepEqual(saved.optimizeTemplates[UC].playlists, ['Dark Bible Study'])
  // video len lich thuong (chua cong khai, khong phai Cong chieu)
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => localStorage.setItem('opt-vis-Prem0000001', JSON.stringify('Đã lên lịch')))
  await f.commands.optimize_list(UC)
  assert.equal(S.videos.length, 7)
  assert(S.videos.every((v) => v.status === 'new'))
  await f.commands.optimize_run({ channelKey: UC, ids: ['Prem0000001', VID] })
  // len lich: chua thich / binh luan / ghim duoc -> van "chua toi uu" (lan sau lam tiep)
  assert.deepEqual(S.videos.slice(0, 2).map((v) => v.status), ['new', 'done'], logs.join('\n'))
  assert.match(S.videos[0].warnings.join(' '), /Đã lên lịch/, 'len lich: khong binh luan')
  assert.deepEqual(S.videos[0].missing, ['thích', 'bình luận', 'ghim'])
  assert.deepEqual((await events(mock, 'comment')).map((e) => e.text), [`${TITLE} | Dark Bible Study`])
  const db = JSON.parse(fs.readFileSync(path.join(tmp, 'optimized.json'), 'utf8'))
  assert.deepEqual(Object.keys(db[UC]).sort(), ['Prem0000001', VID].sort())
  assert.deepEqual([db[UC][VID].liked, db[UC][VID].commented, db[UC][VID].pinned, db[UC][VID].missing], [true, true, true, []], 'luu dung ket qua da kiem lai')
  assert.deepEqual(S.videos.find((v) => v.id === VID).missing, [])
  // quet lai: video da toi uu "Da toi uu"; video cong chieu van thieu viec o trang xem video (lay tu db)
  await f.commands.optimize_list(UC)
  assert.equal(S.videos.find((v) => v.id === VID).status, 'done')
  assert.deepEqual(S.videos.find((v) => v.id === 'Prem0000001').missing.slice(-3), ['thích', 'bình luận', 'ghim'])
  // da toi gio, da cong khai (danh sach quet van ghi "Đã lên lịch"): doc lai o trang Chi tiet -> thich / binh luan duoc
  await page.eval(() => localStorage.setItem('opt-vis-Prem0000001', JSON.stringify('Công khai')))
  mock.events.length = 0
  await f.commands.optimize_run({ channelKey: UC, ids: ['Prem0000001'] })
  const prem = S.videos.find((v) => v.id === 'Prem0000001')
  assert.equal(prem.visibility, 'Công khai', logs.join('\n'))
  assert.deepEqual([prem.status, prem.missing], ['done', []], logs.join('\n'))
  assert.equal((await events(mock, 'comment')).length, 1)
  assert.match(logs.join('\n'), /chế độ hiển thị giờ là "Công khai" \(lúc quét: "Đã lên lịch"\)/)
  await page.eval(() => localStorage.removeItem('opt-vis-Prem0000001'))
  // tu toi uu sau khi dang (mau tu uploader: afterUploadTemplate): xep hang cho, toi gio thi chay
  mock.events.length = 0
  const pendRead = () => JSON.parse(fs.readFileSync(path.join(tmp, 'optimize-pending.json'), 'utf8'))
  ctx.afterUpload({ videoId: 'NeverProp01', title: 'God Was Never Their Property', channelId: UC })
  assert(!fs.existsSync(path.join(tmp, 'optimize-pending.json')), 'khong co mau (khong con gi de lam) -> khong xep')
  ctx.afterUpload({ videoId: 'NeverProp01', title: 'God Was Never Their Property', tpl: afterUploadTemplate(defaultTemplate(), [], { after: true }), channelId: UC })
  assert.equal(await f.processPending(Date.now()), 0, 'chua toi gio (cho YouTube xu ly)')
  assert.equal(await f.processPending(Date.now() + 16 * 60e3), 1, logs.slice(-5).join('\n'))
  assert(JSON.parse(fs.readFileSync(path.join(tmp, 'optimized.json'), 'utf8'))[UC].NeverProp01)
  assert.deepEqual(pendRead(), [])
  assert.equal((await events(mock, 'save')).length, 0, 'hop thoai tai len da dat cac muc -> khong luu lai')
  assert.deepEqual((await events(mock, 'comment')).map((e) => e.text), ['God Was Never Their Property: John 1 and Black Faith'])
  // muc hop thoai chua dat duoc (missed) -> dat lai sau khi dang; preset sua sau khi dang -> gia tri moi nhat
  mock.events.length = 0
  const preset = { id: 'p1', optimizeAfterUpload: true, optimize: { ...defaultTemplate(), ai: 'no', category: '27', license: 'creativeCommon', remix: 'audio', comment: 'Mẫu preset: {tieu_de}' } }
  ctx.afterUpload({ videoId: 'Maccabee001', title: 'Who Decides?', tpl: afterUploadTemplate(preset.optimize, ['remix', 'category'], { after: true }), presetId: 'p1', channelId: UC })
  const pend = pendRead()
  assert.deepEqual([pend[0].presetId, pend[0].tpl.ai, pend[0].tpl.category, pend[0].tpl.remix, pend[0].tpl.license], ['p1', 'keep', '27', 'audio', 'keep'], 'chi cac muc chua dat duoc')
  saved.presets = [{ ...preset, optimize: { ...preset.optimize, remix: 'none', comment: 'Mẫu mới: {tieu_de}' } }]
  assert.equal(await f.processPending(Date.now() + 16 * 60e3), 1, logs.slice(-5).join('\n'))
  const [sv] = await events(mock, 'save')
  assert.equal(sv.data.remix, 'Không cho phép phối lại', 'gia tri moi nhat cua preset')
  assert.deepEqual([sv.data.ai, sv.data.category, sv.data.license], ['', 'Giáo dục', 'Giấy phép chuẩn của YouTube'], 'muc da dat trong hop thoai giu nguyen')
  assert.deepEqual((await events(mock, 'comment')).map((e) => e.text), [`Mẫu mới: ${S.videos.find((v) => v.id === 'Maccabee001').title}`])
  // kenh khong ghim duoc (bam Ghim 2 lan khong an): video van "Da toi uu", ghi chu "đã thích và bình luận - chưa ghim"
  await flags(page, urls, { 'opt-pinfail': 'silent' })
  f.commands.optimize_template_save({ channelKey: UC, template: { ...KEEP, like: true, comment: 'Ghim thử {tieu_de}', pin: true } })
  await f.commands.optimize_run({ channelKey: UC, ids: ['TheCross001'] })
  const tc = S.videos.find((v) => v.id === 'TheCross001')
  assert.deepEqual([tc.status, tc.missing, tc.note], ['done', [], 'đã thích và bình luận - chưa ghim'], logs.slice(-6).join('\n'))
  const dbx = JSON.parse(fs.readFileSync(path.join(tmp, 'optimized.json'), 'utf8'))[UC].TheCross001
  assert.deepEqual([dbx.liked, dbx.commented, dbx.pinned, dbx.cannotPin, dbx.note, dbx.missing], [true, true, false, true, 'đã thích và bình luận - chưa ghim', []])
  assert.match(logs.join('\n'), /đã thích và bình luận - chưa ghim \(kênh không ghim được\) - tính là đã tối ưu/)
  assert.match(logs[logs.length - 1], /^ok Xong: tối ưu được 1\/1 video\.$/)
  // quet lai: van "Da toi uu" kem ghi chu (khong tinh "ghim" la thieu)
  await flags(page, urls, { 'opt-pinfail': '' })
  await f.commands.optimize_list(UC)
  const tc2 = S.videos.find((v) => v.id === 'TheCross001')
  assert.deepEqual([tc2.status, tc2.missing], ['done', []], JSON.stringify(tc2))
  assert.match(tc2.note, /đã thích và bình luận - chưa ghim/)
  // khong co withChannel -> bao loi ro rang
  ctx.withChannel = null
  await f.commands.optimize_list(UC)
  assert.match(logs[logs.length - 1], /Chưa có tài khoản Google nào/)
}])

// ---- tu chon danh sach phat + quet (chi doc) ----
module.exports.push(['tu chon 3 danh sach phat dau tien; video da o >= 1 danh sach phat thi giu nguyen (khong mo hop thoai)', async ({ page, urls, mock }) => {
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => OPT.save('opt-video-vyiSqHByq24', { ...OPT.fresh(), desc: 'Có mô tả', playlists: [] }))
  const r = await optimizeVideo(page, VID, { ...KEEP, playlistAuto: 3 }, { urls, now: NOW })
  assert.deepEqual([r.changed, r.saved, r.warnings], [['playlists'], true, []])
  const [save] = await events(mock, 'save')
  assert.deepEqual(save.data.playlists, ['PLa', 'PLb', 'PLc'], '3 danh sach dau, khong tich PLd')
  assert.equal(await page.text({ selector: '#pl-trigger .dropdown-trigger-text' }), '3 danh sách phát')
  // da o 1 danh sach (it hon 3, ten khac mau): xong, khong mo hop thoai, khong canh bao
  mock.events.length = 0
  await page.eval(() => OPT.save('opt-video-vyiSqHByq24', { ...OPT.fresh(), desc: 'Có mô tả', playlists: ['PLd'] }))
  const logs = []
  const one = await optimizeVideo(page, VID, { ...KEEP, playlistAuto: 3, playlists: ['Bible Stories'] }, { urls, now: NOW, log: (l, m) => logs.push(`${l} ${m}`) })
  assert.deepEqual([one.changed, one.saved, one.warnings], [[], false, []])
  assert(logs.some((l) => /Video đã có trong danh sách phát \(Sermons\): giữ nguyên/.test(l)), logs.join('\n'))
  assert.equal(await page.count({ selector: 'ytcp-playlist-dialog' }), 0, 'khong mo hop thoai')
  assert.deepEqual(await events(mock, 'save'), [])
}])

module.exports.push(['danh sach phat: kenh chua co danh sach nao / danh sach ve cham -> khong cho 20 giay, khong canh bao', async ({ page, urls, mock }) => {
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => { OPT.save('opt-video-vyiSqHByq24', { ...OPT.fresh(), desc: 'Có mô tả' }); localStorage.setItem('opt-noplaylists', '1') })
  try {
    page.timeout = 20000
    const logs = []
    const t0 = Date.now()
    const r = await optimizeVideo(page, VID, { ...KEEP, playlistAuto: 3 }, { urls, now: NOW, log: (l, m) => logs.push(`${l} ${m}`) })
    assert.deepEqual([r.changed, r.saved, r.warnings], [[], false, []], logs.join('\n'))
    assert(logs.some((l) => /^info Kênh chưa có danh sách phát nào để tự chọn/.test(l)), logs.join('\n'))
    assert(Date.now() - t0 < 15000, `qua lau: ${Date.now() - t0} ms`)
    assert.equal(await page.count({ selector: 'ytcp-playlist-dialog' }), 0, 'da dong hop thoai')
    // quet: kenh khong co danh sach phat -> khong tinh la thieu
    const i = await inspectVideo(page, VID, { ...KEEP, playlistAuto: 3 }, { urls })
    assert.deepEqual([i.missing, i.filled, i.read.playlists.items], [[], ['playlists'], []], JSON.stringify(i))
    // o tich ve cham (2,5 giay sau khi hop thoai hien)
    await page.eval(() => { localStorage.removeItem('opt-noplaylists'); localStorage.setItem('opt-plslow', '1') })
    mock.events.length = 0
    const slow = await optimizeVideo(page, VID, { ...KEEP, playlistAuto: 2 }, { urls, now: NOW })
    assert.deepEqual([slow.changed, slow.warnings], [['playlists'], []])
    assert.deepEqual((await events(mock, 'save'))[0].data.playlists, ['PLa', 'PLb'])
  } finally { await page.eval(() => { localStorage.removeItem('opt-noplaylists'); localStorage.removeItem('opt-plslow') }) }
}])

module.exports.push(['video dang xu ly (that/en-chi-tiet.html): "Phối lại" / "Màn hình kết thúc" bi khoa -> canh bao ngay, muc khac van luu', async ({ page, urls, mock }) => {
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => { OPT.save('opt-video-vyiSqHByq24', { ...OPT.fresh(), desc: 'x' }); localStorage.setItem('opt-processing', '1') })
  try {
    page.timeout = 20000
    const t0 = Date.now()
    const r = await optimizeVideo(page, VID, { ...KEEP, remix: 'none', endScreen: 'latest', ai: 'yes' }, { urls, now: NOW })
    const ms = Date.now() - t0
    assert.deepEqual([r.changed, r.saved], [['ai'], true], JSON.stringify(r))
    assert.match(r.warnings.join('\n'), /Bỏ qua mục "Phối lại cho Shorts": Video đang tải lên \/ xử lý/)
    assert.match(r.warnings.join('\n'), /Bỏ qua mục "Màn hình kết thúc": Studio đang khoá mục "Màn hình kết thúc"/)
    assert(ms < 20000, `khong cho het 20 giay moi muc: ${ms} ms`)
    // quet: phoi lai khong doc duoc (tinh la thieu kem ghi chu), man hinh ket thuc khoa
    const i = await inspectVideo(page, VID, { ...KEEP, remix: 'none', endScreen: 'latest' }, { urls })
    assert(i.missing.includes('remix') && i.missing.includes('endScreen'), JSON.stringify(i))
    assert.match(i.notes.join('\n'), /Không đọc được mục "Phối lại cho Shorts"/)
  } finally { await page.eval(() => localStorage.removeItem('opt-processing')) }
}])

module.exports.push(['hop thoai "Xác minh danh tính của bạn" / trust tiers: dung video, khong bam "Tiếp theo"', async ({ page, urls, mock }) => {
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => { OPT.save('opt-video-vyiSqHByq24', { ...OPT.fresh(), desc: 'x' }); localStorage.setItem('opt-verify', 'load') })
  try {
    page.timeout = 4000
    const e1 = await optimizeVideo(page, VID, { ...KEEP, ai: 'yes', remix: 'none' }, { urls, now: NOW }).then(() => null, (e) => e)
    assert(e1 && e1.code === 'verify', String(e1 && e1.message))
    assert.match(e1.message, /Xác minh danh tính của bạn.*không tự xác minh.*trang Tài khoản/s)
    const e2 = await inspectVideo(page, VID, defaultTemplate(), { urls }).then(() => null, (e) => e)
    assert(e2 && e2.code === 'verify', String(e2 && e2.message))
    // hien khi bam Luu
    await page.eval(() => localStorage.setItem('opt-verify', 'save'))
    const e3 = await optimizeVideo(page, VID, { ...KEEP, ai: 'yes' }, { urls, now: NOW }).then(() => null, (e) => e)
    assert(e3 && e3.code === 'verify', String(e3 && e3.message))
    assert.deepEqual(await events(mock, 'save'), [])
    // yt-trust-tiers-wizard-dialog
    await page.eval(() => { localStorage.removeItem('opt-verify'); localStorage.setItem('opt-trust', '1') })
    const e4 = await optimizeVideo(page, VID, { ...KEEP, ai: 'yes' }, { urls, now: NOW }).then(() => null, (e) => e)
    assert(e4 && e4.code === 'verify', String(e4 && e4.message))
    assert.match(e4.message, /hộp thoại xác minh/)
  } finally { await page.eval(() => { localStorage.removeItem('opt-verify'); localStorage.removeItem('opt-trust') }) }
}])

module.exports.push(['quet: video da dien du -> khong thieu muc nao, khong doi gi', async ({ page, urls, mock }) => {
  const steps = []
  const t0 = Date.now()
  const r = await inspectVideo(page, 'DoneVideo01', defaultTemplate(), { urls, onStep: (s) => steps.push(s) })
  const ms = Date.now() - t0
  console.log('quet 1 video:', ms, 'ms', JSON.stringify(r.read))
  assert.deepEqual(r.missing, [], JSON.stringify(r))
  assert.deepEqual(r.filled, ['playlists', 'paidPromotion', 'ai', 'remix', 'tags', 'recordingDate', 'location', 'endScreen'])
  assert.deepEqual(r.unknown, [], 'man hinh ket thuc: mo trinh chinh xem (da co) roi huy')
  assert.deepEqual(r.notes, [])
  assert.equal(r.read.playlists.count, 3)
  assert.equal(r.read.endScreen, true)
  assert.equal(r.read.playlists.items, undefined, 'da o danh sach phat -> khong can mo hop thoai')
  assert.equal(r.read.recordingDate, '2 thg 8, 2026')
  assert.equal(await page.count({ selector: 'ytve-modal-host' }), 0, 'da dong trinh chinh man hinh ket thuc')
  assert(ms < 9000, `qua cham: ${ms} ms`)
  assert(steps.includes('Đọc thông tin'))
  assert.deepEqual(await events(mock, 'save'), [])
  assert.equal(await page.eval(() => document.querySelector('#save').getAttribute('aria-disabled')), 'true', 'khong co thay doi')
}])

module.exports.push(['quet: video moi -> danh sach muc con thieu (mo hop thoai danh sach phat roi dong)', async ({ page, urls, mock }) => {
  const tpl = { ...defaultTemplate(), description: 'Mô tả {tieu_de}', language: 'Tiếng Việt', category: '22', comments: 'on', license: 'creativeCommon', embeddable: 'yes', endScreen: 'keep' }
  const r = await inspectVideo(page, VID, tpl, { urls })
  // the ("Dark Bible Study" tu mac dinh tai len cua kenh) va ngon ngu (Tieng Anh) da co gia tri -> xong, khong ghi de theo mau
  // (yeu cau 14/11/2026: chi lam muc con trong / van la mac dinh YouTube)
  assert.deepEqual(r.missing, ['playlists', 'paidPromotion', 'ai', 'remix', 'recordingDate', 'location'], JSON.stringify(r))
  assert.deepEqual(r.filled, ['description', 'comments', 'tags', 'language', 'license', 'embeddable', 'category'], 'giay phep bi khoa -> khong tinh la thieu')
  assert.deepEqual(r.unknown, [])
  assert.equal(r.title, TITLE)
  assert.deepEqual([r.read.playlists.text, r.read.playlists.count, r.read.playlists.items.length], ['Chọn', 0, 4])
  assert.deepEqual([r.read.paidPromotion, r.read.ai, r.read.remix, r.read.recordingDate, r.read.location], ['', '', 'all', '', ''])
  assert.deepEqual(r.read.license, { value: 'youtube', locked: true })
  assert.equal(await page.count({ selector: 'ytcp-playlist-dialog' }), 0, 'hop thoai da dong')
  assert.deepEqual(await events(mock, 'save'), [])
  assert.equal(await page.eval(() => document.querySelector('#save').getAttribute('aria-disabled')), 'true', 'chi doc: khong co thay doi')
  // sau khi toi uu theo mau -> quet lai khong con thieu (tru muc mau khong lam duoc)
  await optimizeVideo(page, VID, { ...tpl, endScreen: 'keep' }, { urls, now: NOW })
  const again = await inspectVideo(page, VID, tpl, { urls })
  assert.deepEqual(again.missing, [], JSON.stringify(again))
  // mau co ten danh sach phat: video da o danh sach khac -> xong (khong mo hop thoai)
  await page.eval(() => OPT.save('opt-video-LostTribe01', { ...OPT.fresh(), desc: 'x', playlists: ['PLa'] }))
  const named = await inspectVideo(page, 'LostTribe01', { ...KEEP, playlists: ['Sermons'] }, { urls })
  assert.deepEqual([named.missing, named.filled, named.read.playlists.items], [[], ['playlists'], undefined])
  // chua o danh sach nao, mau co ten -> thieu
  await page.eval(() => OPT.save('opt-video-LostTribe01', { ...OPT.fresh(), desc: 'x', playlists: [] }))
  const none = await inspectVideo(page, 'LostTribe01', { ...KEEP, playlists: ['Sermons'] }, { urls })
  assert.deepEqual(none.missing, ['playlists'])
}])

module.exports.push(['quet: muc doc loi -> tinh la thieu kem ghi chu', async ({ page, urls }) => {
  await page.goto(`${urls.studio}/video/DoneVideo02/edit`)
  await page.eval(() => localStorage.setItem('opt-noai', '1'))
  page.timeout = 3000
  const r = await inspectVideo(page, 'DoneVideo02', defaultTemplate(), { urls })
  await page.eval(() => localStorage.removeItem('opt-noai'))
  assert.deepEqual(r.missing, ['ai'])
  assert.match(r.notes.join('\n'), /Không đọc được mục "Sử dụng AI"/)
}])

// Quet trong tinh nang: danh dau trang thai tung video, "toi uu tat ca chua toi uu" chi chay video con thieu.
module.exports.push(['tinh nang: quet doc tung video, chi toi uu video con thieu', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const logs = []
  const steps = new Set()
  let saved = {}
  const state = { f: {} }
  const ctx = {
    state, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls,
    push: () => { for (const v of (state.f.optimize && state.f.optimize.videos) || []) if (v.step) steps.add(v.step) },
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }], find: (k) => (k === UC ? { key: UC, ucId: UC, name: 'Dark Bible Study' } : null) },
    withChannel: async (key, fn) => fn(page),
  }
  // 4 video da dien du, NeverProp01 thieu, Maccabee001 trang loi, VID moi
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => {
    for (const id of ['Prem0000001', 'LostTribe01', 'TheCross001', 'HonorPar001']) OPT.save('opt-video-' + id, { ...OPT.optimized(OPT.videoOf(id)), desc: 'x' })
    OPT.save('opt-video-NeverProp01', { ...OPT.optimized(OPT.videoOf('NeverProp01')), desc: 'x', location: '', playlists: ['PLa'] })
    localStorage.setItem('opt-broken', 'Maccabee001')
  })
  page.timeout = 4000
  const f = require('../../src/features/optimize')(ctx)
  f.start()
  const S = state.f.optimize
  f.commands.optimize_template_save({ channelKey: UC, template: { ...defaultTemplate(), comment: '', like: false } })
  const t0 = Date.now()
  await f.commands.optimize_list(UC)
  console.log('quet 7 video:', Date.now() - t0, 'ms')
  const by = Object.fromEntries(S.videos.map((v) => [v.id, v]))
  assert.deepEqual(S.videos.map((v) => v.status), ['done', 'new', 'done', 'new', 'new', 'done', 'done'], JSON.stringify(S.videos.map((v) => [v.id, v.status, v.missing, v.note])))
  assert.deepEqual(by[VID].missing, ['playlists', 'paidPromotion', 'ai', 'remix', 'recordingDate', 'location', 'endScreen'], 'the da co (mac dinh kenh) -> khong tinh la thieu')
  assert.deepEqual(by.NeverProp01.missing, ['location'], 'da o 1 danh sach phat -> xong')
  assert.match(by.Maccabee001.note, /Không đọc được trang Chi tiết/)
  assert(steps.has('Đang đọc 1/7…') && steps.has('Đang đọc 7/7…'), [...steps].join(', '))
  assert(S.videos.every((v) => !v.step))
  assert.match(logs.join('\n'), /7 video, 3 chưa tối ưu/)
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => localStorage.removeItem('opt-broken'))
  // "toi uu tat ca chua toi uu": chi 3 video con thieu
  mock.events.length = 0
  await f.commands.optimize_run({ channelKey: UC })
  const saves = (await events(mock, 'save')).map((e) => e.id)
  assert.deepEqual(saves, [VID, 'NeverProp01', 'Maccabee001'], logs.slice(-6).join('\n'))
  // chi lam muc quet bao thieu: NeverProp01 chi them vi tri, khong tich them danh sach phat
  const np = (await events(mock, 'save')).find((e) => e.id === 'NeverProp01').data
  assert.deepEqual([np.playlists, np.location], [['PLa'], 'United States'])
  assert(logs.some((l) => /Bắt đầu tối ưu 3 video/.test(l)))
  assert(S.videos.every((v) => v.status === 'done'), JSON.stringify(S.videos.map((v) => [v.id, v.status, v.missing, v.warnings])))
  // mo lai trang: giu trang thai cua lan quet / toi uu
  f.commands.optimize_open()
  assert(S.videos.every((v) => v.status === 'done'))
}])

module.exports.push(['tinh nang: chon so video quet (luu cai dat), bam tieu de mo trang chinh sua video', async ({ page, urls, tmp }) => {
  const path = require('path')
  const logs = []
  const opened = []
  let saved = { optimizeScanLimit: 20 }
  const state = { f: {} }
  const ctx = {
    state, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls, push: () => {},
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: {
      channels: () => [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }],
      find: (k) => (k === UC ? { key: UC, ucId: UC, name: 'Dark Bible Study' } : null),
      openUrl: async (p) => { opened.push(p) },
    },
    withChannel: async (key, fn) => fn(page),
  }
  await page.goto(`${urls.studio}/channel/${UC}/videos/upload`)
  await page.eval(() => localStorage.setItem('opt-pp', '3'))
  page.timeout = 4000
  const f = require('../../src/features/optimize')(ctx)
  f.start()
  const S = state.f.optimize
  assert.equal(S.limit, 20, 'doc tu cai dat')
  assert.deepEqual(S.limits, [5, 10, 20, 30, 50])
  f.commands.optimize_limit('abc')
  assert.deepEqual([S.limit, saved.optimizeScanLimit], [10, 10], 'gia tri la -> mac dinh 10')
  await f.commands.optimize_list({ channelKey: UC, limit: 5 })
  assert.equal(saved.optimizeScanLimit, 5, 'luu so video da chon')
  assert.deepEqual(S.videos.map((v) => v.id), ['Prem0000001', VID, 'LostTribe01', 'NeverProp01', 'Maccabee001'], 'chi 5 video, qua 2 trang')
  assert.match(logs.join('\n'), /: 5 video/)
  // mo lai trang: giu so da chon
  f.commands.optimize_open()
  assert.equal(S.limit, 5)
  // bam tieu de: mo trang chinh sua video trong khung Studio, dung kenh
  await f.commands.optimize_open_video({ channelKey: UC, id: VID })
  assert.deepEqual(opened, [{ channelKey: UC, url: `${urls.studio}/video/${VID}/edit` }])
  await f.commands.optimize_open_video({ channelKey: UC, id: '' })
  assert.equal(opened.length, 1, 'khong ro video thi khong mo')
}])

// Quet toan bo: 2 video moi nhat cua MOI kenh da tick, lan luot tung kenh (withChannel); ket qua theo kenh, luu lai;
// toi uu cac video con thieu cua moi kenh. Kenh 2 hien hop thoai "Xác minh danh tính" -> dung cac video con lai cua kenh do.
module.exports.push(['tinh nang: quet toan bo (2 video moi kenh), toi uu cac kenh, hop thoai xac minh dung kenh do', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const UC2 = 'UCmock000000000000000000' // kenh thu hai trang Noi dung gia cung hien danh sach
  const logs = []
  let saved = {}
  const state = { f: {} }
  const switched = []
  let block2 = true
  const chans = [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }, { key: UC2, ucId: UC2, name: 'Kênh Thứ Hai', handle: '@KenhThuHai' }]
  const mk = (st) => ({
    state: st, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls, push: () => {},
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => chans, find: (k) => chans.find((c) => c.key === k) || null },
    // kenh 2: trang Chi tiet hien hop thoai xac minh danh tinh
    withChannel: async (key, fn) => {
      switched.push(key)
      await page.goto(`${urls.studio}/video/${VID}/edit`)
      await page.eval((on) => { if (on) localStorage.setItem('opt-verify', 'load'); else localStorage.removeItem('opt-verify') }, key === UC2 && block2)
      return fn(page)
    },
  })
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => OPT.save('opt-video-Prem0000001', { ...OPT.optimized(OPT.videoOf('Prem0000001')), desc: 'x' }))
  page.timeout = 4000
  const f = require('../../src/features/optimize')(mk(state))
  f.start()
  const S = state.f.optimize
  f.commands.optimize_template_save({ channelKey: 'default', template: { ...defaultTemplate(), comment: '', like: false } })
  await f.commands.optimize_scan_all()
  assert.deepEqual(switched, [UC, UC2], 'lan luot tung kenh')
  assert.deepEqual(S.all.groups.map((g) => [g.key, g.name, g.videos.map((v) => v.id)]), [[UC, 'Dark Bible Study', ['Prem0000001', VID]], [UC2, 'Kênh Thứ Hai', ['Prem0000001', VID]]])
  const g1 = S.all.groups[0].videos
  assert.deepEqual(g1.map((v) => v.status), ['done', 'new'], JSON.stringify(g1))
  assert.deepEqual(g1[1].missing, ['playlists', 'paidPromotion', 'ai', 'remix', 'recordingDate', 'location', 'endScreen'])
  const g2 = S.all.groups[1].videos
  assert(g2.every((v) => v.status === 'new' && v.unread && /Xác minh danh tính của bạn/.test(v.note)), JSON.stringify(g2))
  assert.match(logs.join('\n'), /error Kênh Kênh Thứ Hai: YouTube Studio đang hiện hộp thoại "Xác minh danh tính của bạn"/)
  assert.match(logs.join('\n'), /Quét toàn bộ xong: 2 kênh, 3 video chưa tối ưu/)
  assert.equal(S.all.running, false)
  // danh sach rieng cua kenh 1 cung thay (cung doi tuong)
  assert.equal(S.channelKey, UC)
  assert.deepEqual(S.videos.map((v) => v.id), ['Prem0000001', VID])
  // mo lai tool: ket qua quet toan bo con nguyen (optimize-scan.json)
  const state2 = { f: {} }
  require('../../src/features/optimize')(mk(state2)).start()
  assert.deepEqual(state2.f.optimize.all.groups.map((g) => [g.key, g.videos.map((v) => v.status)]), [[UC, ['done', 'new']], [UC2, ['new', 'new']]])
  // toi uu cac video con thieu cua moi kenh (chi cac muc quet bao thieu)
  mock.events.length = 0
  switched.length = 0
  await f.commands.optimize_run_all()
  assert.deepEqual(switched, [UC, UC2])
  assert.deepEqual((await events(mock, 'save')).map((e) => e.id), [VID], 'kenh 2 bi chan: khong luu gi')
  assert.deepEqual(S.all.groups[0].videos.map((v) => v.status), ['done', 'done'], JSON.stringify(S.all.groups[0].videos))
  const b = S.all.groups[1].videos
  assert.deepEqual(b.map((v) => v.status), ['error', 'error'])
  assert(b.every((v) => /Xác minh danh tính của bạn/.test(v.error)), JSON.stringify(b))
  assert.equal(logs.filter((l) => /^error The Dead in Christ/.test(l)).length, 1, 'chi video dau cua kenh bi chan duoc mo')
  // het chan: video chua doc duoc trang Chi tiet (unread) -> doc truoc, chi lam muc con thieu; video da du (toi uu tay /
  // lan truoc) khong bi ap ca mau, khong luu gi (loi 0.7.3: ghi de 8 muc cua video nguoi dung da toi uu tay)
  block2 = false
  for (const v of b) Object.assign(v, { status: 'new', error: '', unread: true, missing: undefined })
  mock.events.length = 0
  await f.commands.optimize_run_all()
  assert.deepEqual((await events(mock, 'save')).map((e) => e.id), [], 'ca 2 video da toi uu o lan chay truoc: khong luu gi')
  assert.deepEqual(S.all.groups[1].videos.map((v) => [v.status, v.unread]), [['done', false], ['done', false]], JSON.stringify(S.all.groups[1].videos))
  assert.equal(logs.filter((l) => /các mục trong Studio đã đủ theo mẫu, không làm lại/.test(l)).length, 2, 'doc truoc roi moi quyet dinh, khong ap ca mau')
  // chua tick kenh nao
  chans.length = 0
  await f.commands.optimize_scan_all()
  assert.match(logs[logs.length - 1], /Chưa tick kênh nào/)
}])

// Video lan truoc da "Đã tối ưu" (quet thay du, hoac tool da toi uu xong): quet lai KHONG mo trang Chi tiet cua video do,
// hien "Đã tối ưu" ngay kem ghi chu; nho qua lan mo lai tool (optimized.json, ca khi mat optimize-scan.json).
// "Quét lại" o mot video: ep doc lai, ket qua moi quyet dinh lan quet sau.
module.exports.push(['tinh nang: quet lai bo qua video da toi uu (khong mo trang Chi tiet), "Quét lại" ep doc', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const logs = []
  let saved = {}
  const chans = [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }]
  const mk = (state) => ({
    state, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls, push: () => {},
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => chans, find: (k) => chans.find((c) => c.key === k) || null },
    withChannel: async (key, fn) => fn(page),
  })
  // trang Chi tiet da mo tu moc `from` (GET /studio/video/<id>/edit)
  const opened = (from) => mock.hits.slice(from).map((h) => /^GET \/studio\/video\/([\w-]+)\/edit/.exec(h)).filter(Boolean).map((m) => m[1])
  const DONE4 = ['Prem0000001', 'LostTribe01', 'TheCross001', 'HonorPar001']
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval((ids) => {
    for (const id of ids) OPT.save('opt-video-' + id, { ...OPT.optimized(OPT.videoOf(id)), desc: 'x' })
    OPT.save('opt-video-NeverProp01', { ...OPT.optimized(OPT.videoOf('NeverProp01')), desc: 'x', location: '', playlists: ['PLa'] })
    localStorage.setItem('opt-broken', 'Maccabee001')
  }, DONE4)
  page.timeout = 4000
  let state = { f: {} }
  let f = require('../../src/features/optimize')(mk(state))
  f.start()
  let S = state.f.optimize
  f.commands.optimize_template_save({ channelKey: UC, template: { ...defaultTemplate(), comment: '', like: false } })
  const by = () => Object.fromEntries(S.videos.map((v) => [v.id, v]))
  // lan 1: doc ca 7 video
  let mark = mock.hits.length
  await f.commands.optimize_list(UC)
  assert.deepEqual(opened(mark).sort(), S.videos.map((v) => v.id).sort(), 'lan dau mo trang Chi tiet cua moi video')
  assert.deepEqual(S.videos.map((v) => v.status), ['done', 'new', 'done', 'new', 'new', 'done', 'done'])
  assert.match(logs[logs.length - 1], /: 7 video, 3 chưa tối ưu\.$/, 'chua bo qua video nao')
  const db1 = JSON.parse(fs.readFileSync(path.join(tmp, 'optimized.json'), 'utf8'))
  assert.deepEqual(Object.keys(db1), ['_scanned'], 'chi quet: khong tao ban ghi toi uu')
  assert.deepEqual(Object.entries(db1._scanned[UC]).filter(([, r]) => r.done).map(([id]) => id).sort(), [...DONE4].sort())
  // lan 2 (mo lai tool): 4 video da du -> khong mo trang Chi tiet, "Đã tối ưu" ngay
  state = { f: {} }
  f = require('../../src/features/optimize')(mk(state))
  f.start()
  S = state.f.optimize
  mark = mock.hits.length
  await f.commands.optimize_list(UC)
  assert.deepEqual(opened(mark).sort(), [VID, 'NeverProp01', 'Maccabee001'].sort(), 'chi doc video chua toi uu')
  for (const id of DONE4) assert.deepEqual([by()[id].status, by()[id].missing, by()[id].note], ['done', [], 'Đã tối ưu ở lần trước: không quét lại.'], id)
  assert.deepEqual(by().NeverProp01.missing, ['location'])
  assert.match(logs[logs.length - 1], /^ok Kênh Dark Bible Study: 7 video, 3 chưa tối ưu \(bỏ qua 4 video đã tối ưu\)\.$/)
  // toi uu 3 video con lai; video bo qua khong bi toi uu lai
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => localStorage.removeItem('opt-broken'))
  mock.events.length = 0
  await f.commands.optimize_run({ channelKey: UC })
  assert.deepEqual((await events(mock, 'save')).map((e) => e.id), [VID, 'NeverProp01', 'Maccabee001'], logs.slice(-6).join('\n'))
  assert(S.videos.every((v) => v.status === 'done'))
  // lan 3: moi video da toi uu -> khong mo trang Chi tiet nao
  mark = mock.hits.length
  await f.commands.optimize_list(UC)
  assert.deepEqual(opened(mark), [])
  assert.match(logs[logs.length - 1], /: 7 video, 0 chưa tối ưu \(bỏ qua 7 video đã tối ưu\)\.$/)
  assert(S.videos.every((v) => v.status === 'done' && /không quét lại/.test(v.note)))
  // "Tối ưu tất cả chưa tối ưu": khong co video nao
  await f.commands.optimize_run({ channelKey: UC })
  assert.match(logs[logs.length - 1], /Không có video nào cần tối ưu/)
  // mat optimize-scan.json: van nho qua optimized.json (ban ghi toi uu + ket qua quet)
  fs.unlinkSync(path.join(tmp, 'optimize-scan.json'))
  state = { f: {} }
  f = require('../../src/features/optimize')(mk(state))
  f.start()
  S = state.f.optimize
  assert.equal(S.videos.length, 0)
  mark = mock.hits.length
  await f.commands.optimize_list(UC)
  assert.deepEqual(opened(mark), [], 'khong co ket qua quet da luu van bo qua')
  assert(S.videos.every((v) => v.status === 'done'), JSON.stringify(S.videos.map((v) => [v.id, v.status])))
  // "Quét lại" mot video: doc lai trang Chi tiet; thay thieu -> lan quet sau doc lai video do
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => OPT.save('opt-video-LostTribe01', { ...OPT.optimized(OPT.videoOf('LostTribe01')), desc: 'x', location: '' }))
  mark = mock.hits.length
  await f.commands.optimize_rescan({ channelKey: UC, id: 'LostTribe01' })
  assert.deepEqual(opened(mark), ['LostTribe01'])
  assert.deepEqual([by().LostTribe01.status, by().LostTribe01.missing], ['new', ['location']], logs.slice(-3).join('\n'))
  assert.match(logs[logs.length - 1], /quét lại xong, còn thiếu 1 mục/)
  mark = mock.hits.length
  await f.commands.optimize_list(UC)
  assert.deepEqual(opened(mark), ['LostTribe01'], 'chi doc lai video con thieu')
  assert.match(logs[logs.length - 1], /: 7 video, 1 chưa tối ưu \(bỏ qua 6 video đã tối ưu\)\.$/)
  // "Quét lại" video da du: van "Đã tối ưu" (lan sau lai bo qua)
  mark = mock.hits.length
  await f.commands.optimize_rescan({ channelKey: UC, id: 'HonorPar001' })
  assert.deepEqual([opened(mark), by().HonorPar001.status, by().HonorPar001.note], [['HonorPar001'], 'done', ''])
  // quet toan bo: 2 video moi nhat da toi uu -> khong mo trang Chi tiet
  mark = mock.hits.length
  await f.commands.optimize_scan_all()
  assert.deepEqual(opened(mark), [])
  assert.deepEqual(S.all.groups[0].videos.map((v) => [v.id, v.status]), [['Prem0000001', 'done'], [VID, 'done']])
  assert.match(logs[logs.length - 1], /Quét toàn bộ xong: 1 kênh, 0 video chưa tối ưu \(bỏ qua 2 video đã tối ưu\)\./)
}])

// "Quét và tối ưu" (mot nut): quet roi toi uu luon cac video con thieu trong CUNG lan mo kenh (khong lap lai quet + toi uu).
// Video Cong chieu (ca khi chua toi gio) van thich / binh luan / ghim duoc.
module.exports.push(['tinh nang: "Quét và tối ưu" + "Quét và tối ưu toàn bộ"; video Công chiếu vẫn bình luận được', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const logs = []
  const labels = []
  let saved = {}
  const chans = [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }]
  const mk = (state) => ({
    state, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls, push: () => {},
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => chans, find: (k) => chans.find((c) => c.key === k) || null },
    withChannel: async (key, fn, o) => { labels.push(o && o.label); return fn(page) },
  })
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  await page.eval(() => { for (const id of ['LostTribe01', 'NeverProp01', 'Maccabee001', 'TheCross001', 'HonorPar001']) OPT.save('opt-video-' + id, { ...OPT.optimized(OPT.videoOf(id)), desc: 'x' }) })
  page.timeout = 4000
  let state = { f: {} }
  let f = require('../../src/features/optimize')(mk(state))
  f.start()
  let S = state.f.optimize
  f.commands.optimize_template_save({ channelKey: UC, template: { ...defaultTemplate(), comment: '{tieu_de}' } })
  mock.events.length = 0
  await f.commands.optimize_list({ channelKey: UC, optimize: true })
  assert.deepEqual(labels, ['Quét và tối ưu'], 'mot lan mo kenh cho ca quet va toi uu')
  assert.deepEqual((await events(mock, 'save')).map((e) => e.id).sort(), ['Prem0000001', VID].sort(), logs.join('\n'))
  const prem = S.videos.find((v) => v.id === 'Prem0000001')
  assert.equal(prem.visibility, 'Đang công chiếu')
  assert.deepEqual([prem.status, prem.missing], ['done', []], logs.join('\n'))
  assert.equal((await events(mock, 'comment')).length, 2, 'ca video Cong chieu cung duoc binh luan')
  assert(S.videos.every((v) => v.status === 'done'), JSON.stringify(S.videos.map((v) => [v.id, v.status])))
  assert(!logs.some((l) => /chưa thích \/ bình luận được/.test(l)), logs.join('\n'))
  assert.match(logs.join('\n'), /Kênh Dark Bible Study: tối ưu luôn 2 video còn thiếu\./)
  assert.match(logs[logs.length - 1], /^ok Xong: tối ưu được 2\/2 video\.$/)
  assert.equal(S.busy, false)
  // nut cu (chi quet) van dung duoc: khong toi uu gi
  labels.length = 0
  mock.events.length = 0
  await f.commands.optimize_list(UC)
  assert.deepEqual(labels, ['Quét video'])
  assert.deepEqual(await events(mock, 'save'), [])
  // "Quét và tối ưu toàn bộ": video moi nhat chua toi uu -> quet + toi uu ngay
  fs.unlinkSync(path.join(tmp, 'optimized.json'))
  fs.unlinkSync(path.join(tmp, 'optimize-scan.json'))
  await page.eval((id) => localStorage.removeItem('opt-video-' + id), VID)
  state = { f: {} }
  f = require('../../src/features/optimize')(mk(state))
  f.start()
  S = state.f.optimize
  labels.length = 0
  mock.events.length = 0
  await f.commands.optimize_scan_all({ optimize: true })
  assert.deepEqual(labels, ['Quét và tối ưu toàn bộ'])
  assert((await events(mock, 'save')).some((e) => e.id === VID), logs.slice(-8).join('\n'))
  assert.deepEqual(S.all.groups[0].videos.map((v) => v.status), ['done', 'done'], JSON.stringify(S.all.groups[0].videos))
  assert.match(logs.join('\n'), /Quét toàn bộ xong: 1 kênh/)
  assert.equal(S.all.running, false)
}])

// Loi nguoi dung bao (11/2026): tu toi uu hang cho sau khi dang chen ngang luc dang dung tinh nang khac
// (dang chuyen kenh cho viec khac thi tool "Tự tối ưu 1 video vừa đăng" va chuyen sang kenh khac).
// Hang cho chi tu chay khi tool ranh han (ctx.busyReason, src/idle.js); chua ranh thi giu video trong hang cho.
// Cong tac "Tự tối ưu video sau khi đăng" (settings.optimizeAuto) tat thi khong tu chay; "Chạy ngay" / "Bỏ khỏi hàng chờ".
module.exports.push(['tinh nang: hang cho tu toi uu chi chay khi tool ranh, cong tac tat, Chạy ngay / Bỏ khỏi hàng chờ', async ({ page, urls, mock, tmp }) => {
  const path = require('path')
  const fs = require('fs')
  const logs = []
  let saved = { presets: [{ id: 'mac-dinh', name: 'Mặc định', optimizeAfterUpload: true }] }
  const state = { f: {} }
  let busy = 'Cộng đồng đang chạy'
  const ran = []
  const ctx = {
    state, push: () => {}, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls,
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => [{ key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }], find: (k) => (k === UC ? { key: UC, ucId: UC, name: 'Dark Bible Study' } : null) },
    withChannel: async (key, fn) => { ran.push(key); return fn(page) },
    busyReason: () => busy,
  }
  await page.goto(`${urls.studio}/video/${VID}/edit`)
  const f = require('../../src/features/optimize')(ctx)
  f.start()
  const S = state.f.optimize
  const pend = () => JSON.parse(fs.readFileSync(path.join(tmp, 'optimize-pending.json'), 'utf8')).map((x) => x.id)
  const tpl = afterUploadTemplate({ ...KEEP, like: true, comment: 'Tự động: {tieu_de}' }, [], { after: true })
  ctx.afterUpload({ videoId: 'NeverProp01', title: 'God Was Never Their Property', tpl, presetId: 'mac-dinh', channelId: UC })
  ctx.afterUpload({ videoId: 'LostTribe01', title: 'Lost Tribe', tpl, presetId: 'mac-dinh', channelId: UC })
  const later = Date.now() + 16 * 60e3
  // tool dang ban (viec khac / nguoi dung vua thao tac): khong chay, khong bo video khoi hang cho
  mock.events.length = 0
  assert.equal(await f.processPending(later), 0, 'dang ban -> khong tu chay')
  assert.equal(await f.processPending(later), 0)
  assert.deepEqual(ran, [], 'khong chuyen kenh / khong chen vao khung Studio')
  assert.deepEqual(pend(), ['NeverProp01', 'LostTribe01'], 'van giu trong hang cho')
  // trang Toi uu video thay hang cho: ten, kenh, gio chay, mau
  assert.deepEqual(S.pending.map((x) => [x.id, x.title, x.channelName, x.preset]), [['NeverProp01', 'God Was Never Their Property', 'Dark Bible Study', 'Mặc định'], ['LostTribe01', 'Lost Tribe', 'Dark Bible Study', 'Mặc định']])
  assert(Date.parse(S.pending[0].due) > Date.now() + 14 * 60e3, 'gio chay = gio dang + 15 phut')
  assert.equal(S.auto, true, 'mac dinh bat (theo mau)')
  assert.match(S.pendingWait, /chờ tool rảnh: Cộng đồng đang chạy/)
  assert.equal(logs.filter((l) => /Hàng chờ tự tối ưu: 2 video đã tới giờ nhưng chưa chạy vì Cộng đồng đang chạy/.test(l)).length, 1, 'chi ghi nhat ky mot lan')
  busy = 'bạn vừa dùng tool (chờ 5 phút không thao tác, còn khoảng 3 phút)'
  assert.equal(await f.processPending(later), 0, 'vua co lenh tu giao dien -> khong chay')
  assert.deepEqual(ran, [])
  // tat cong tac: ranh cung khong chay, hang cho giu nguyen
  f.commands.optimize_auto(false)
  assert.deepEqual([saved.optimizeAuto, S.auto], [false, false])
  busy = ''
  assert.equal(await f.processPending(later), 0, 'tat cong tac -> khong tu chay')
  assert.deepEqual(ran, [])
  assert.deepEqual(pend(), ['NeverProp01', 'LostTribe01'])
  assert.match(S.pendingWait, /Tự tối ưu đang tắt/)
  // dang tat van xep video moi (de bam Chạy ngay), nhat ky noi ro
  ctx.afterUpload({ videoId: 'TheCross001', title: 'The Cross', tpl, presetId: 'mac-dinh', channelId: UC })
  assert.match(logs[logs.length - 1], /Tự tối ưu đang tắt: bấm "Chạy ngay" ở trang Tối ưu video/)
  // Bỏ khỏi hàng chờ
  f.commands.optimize_pending_remove({ id: 'TheCross001' })
  assert.deepEqual(pend(), ['NeverProp01', 'LostTribe01'])
  assert.deepEqual(S.pending.map((x) => x.id), ['NeverProp01', 'LostTribe01'])
  // Chạy ngay (nguoi dung bam): chay du dang tat / chua toi gio
  await f.commands.optimize_pending_run({ ids: ['LostTribe01'] })
  assert.deepEqual(ran, [UC])
  assert.deepEqual(pend(), ['NeverProp01'])
  assert.match(logs.join('\n'), /Tối ưu ngay 1 video trong hàng chờ tự tối ưu \(bạn bấm "Chạy ngay"\)/)
  const cm = await events(mock, 'comment')
  assert.equal(cm.length, 1, logs.slice(-5).join('\n'))
  assert.match(cm[0].text, /^Tự động: /)
  // bat lai + ranh han: tu chay, nhat ky noi ro ly do va cach tat
  f.commands.optimize_auto(true)
  ran.length = 0
  assert.equal(await f.processPending(later), 1, logs.slice(-5).join('\n'))
  assert.deepEqual(ran, [UC])
  assert.deepEqual(pend(), [])
  assert.deepEqual(S.pending, [])
  assert(logs.includes('info Tự tối ưu 1 video vừa đăng (theo "Tự tối ưu sau khi đăng" của mẫu "Mặc định"; tắt ở trang Tối ưu video).'), logs.join('\n'))
  assert.equal(S.pendingWait, '')
}])

module.exports.push(
  ['HTML that (loi-trang 20/12): binh luan co emoji (YouTube ve thanh <img alt>) van nhan ra la cua kenh', async ({ page, urls }) => {
    const { _t } = require('../../src/flows/optimize')
    await page.goto(`${urls.studio}/that-optimize/binh-luan-emoji`)
    const text = 'Donate to Us:\nhttps://ko-fi.com/dark_team_official\n\n👉 Get the ebook here: https://darknetworkofficial.uk/'
    const r = await _t.scanThreads(page, text, { name: 'Dark Biblical Epics', handle: '@darkBiblicalEpics6868', ucId: '' })
    assert(r.match, JSON.stringify(r))
    assert.equal((await _t.scanThreads(page, 'Bình luận khác 👉 hẳn', { handle: '@darkBiblicalEpics6868' })).match, null)
  }],

  ['binh luan co emoji: dang, nhan ra, chay lai khong dang trung (loi that 23/12)', async ({ page, urls, logs }) => {
    await page.goto(`${urls.youtube}/watch?v=${VID}`)
    await page.eval(() => localStorage.clear())
    const text = 'EBED MELECH 2026 🎬 Full Movie ❤️ in 4k'
    const o = { urls, channel: CH, like: false, pin: false, log: (l, m) => logs.push(`${l} ${m}`) }
    const r = await commentAndPin(page, VID, text, o)
    assert.equal(r.commented, true, logs.join('\n'))
    const again = await commentAndPin(page, VID, text, o)
    assert.equal(again.posted, false, 'khong dang lai')
  }],
)

// ---- 26/12/2026: "video da toi uu roi quet lai van lam lai, da binh luan roi van binh luan lai" ----
const featureCtx = (page, urls, tmp, logs, saved = {}) => {
  const path = require('path')
  const state = { f: {} }
  const ch = { key: UC, ucId: UC, name: 'Dark Bible Study', handle: '@DarkBibleStudy999' }
  const ctx = {
    state, push: () => {}, log: (l, m) => logs.push(`${l} ${m}`), logFile: (n) => path.join(tmp, n), urls,
    store: { get settings() { return saved }, save: (p) => { saved = { ...saved, ...p } } }, refreshSettings: () => {},
    stopped: () => false, resetStop: () => {},
    accounts: { channels: () => [ch], find: (k) => (k === UC ? ch : null) },
    withChannel: async (key, fn) => fn(page),
  }
  const f = require('../../src/features/optimize')(ctx)
  f.start()
  return { ctx, f, S: state.f.optimize, db: () => JSON.parse(fs.readFileSync(path.join(tmp, 'optimized.json'), 'utf8')) }
}

module.exports.push(
  ['danh sach phat cua video nap cham ("Chọn" vai giay dau): khong tinh la thieu, khong mo hop thoai tich lai (nhat ky that 24-26/12)', async ({ page, urls, mock }) => {
    await page.goto(`${urls.studio}/video/Prem0000001/edit`)
    await page.eval(() => { OPT.save('opt-video-Prem0000001', { ...OPT.optimized(OPT.videoOf('Prem0000001')), desc: 'x' }); localStorage.setItem('opt-pllate', '2500') })
    const r = await inspectVideo(page, 'Prem0000001', { ...KEEP, playlistAuto: 3 }, { urls })
    assert.deepEqual(r.missing, [])
    const o = await optimizeVideo(page, 'Prem0000001', { ...KEEP, playlistAuto: 3 }, { urls })
    assert.deepEqual(o.changed, [])
    assert.equal((await events(mock, 'pl-dialog')).length, 0, 'khong mo hop thoai danh sach phat')
  }],

  ['lan truoc da gui binh luan ma khong thay tren trang: KHONG gui them; bao ngay khi vua gui', async ({ page, urls, mock }) => {
    await flags(page, urls, { 'opt-cmtlocal': true })
    let sent = 0
    const r = await commentAndPin(page, VID, TITLE, { urls, like: false, channel: CH, onSent: () => { sent++ } })
    assert.deepEqual([r.posted, r.commented, sent], [true, false, 1])
    const r2 = await commentAndPin(page, VID, TITLE, { urls, like: true, channel: CH, sent: true, onSent: () => { sent++ } })
    assert.deepEqual([r2.posted, r2.commented, r2.sentBefore, r2.liked, sent], [false, true, true, true, 1])
    assert.equal((await events(mock, 'comment')).length, 1, 'chi mot binh luan')
  }],

  ['tinh nang: YouTube giu binh luan -> quet lai nhieu lan van chi mot binh luan, lan sau tinh la xong; ban ghi 0.8.1 cung nhan ra', async ({ page, urls, mock, tmp }) => {
    const logs = []
    const { f, S, db } = featureCtx(page, urls, tmp, logs)
    f.commands.optimize_template_save({ channelKey: UC, template: { ...KEEP, comment: '{tieu_de}', pin: true } })
    await flags(page, urls, { 'opt-cmtlocal': true })
    await f.commands.optimize_run({ channelKey: UC, ids: [VID] })
    assert(db()[UC][VID].commentSent, 'nho da gui')
    await f.commands.optimize_list({ channelKey: UC, limit: 5, optimize: true })
    assert.equal(S.videos.find((v) => v.id === VID).status, 'done', JSON.stringify(S.videos.find((v) => v.id === VID)))
    await f.commands.optimize_list({ channelKey: UC, limit: 5, optimize: true })
    const mine = (await events(mock, 'comment')).filter((e) => e.text === TITLE)
    assert.equal(mine.length, 1, logs.join('\n'))
    // ban ghi cua 0.8.1: chi co canh bao "khong thay binh luan hien ra"
    const ot = require('../../src/optimize-template')
    assert(ot.commentSent({ commented: false, missing: ['bình luận', 'ghim'], warnings: ['Đã bấm "Bình luận" nhưng không thấy bình luận hiện ra dưới video.'] }))
  }],

  ['tinh nang: loi khong doi sau 2 lan -> quet bo qua (khong lam lai mai); "Quét lại" thi thu them', async ({ page, urls, tmp }) => {
    const logs = []
    const { f, S, db } = featureCtx(page, urls, tmp, logs)
    page.timeout = 3000
    f.commands.optimize_template_save({ channelKey: UC, template: { ...KEEP, location: 'Xứ Không Có Thật' } })
    await page.goto(`${urls.studio}/video/${VID}/edit`)
    // cac video khac da co vi tri: bai kiem chi con VID bi loi
    await page.eval((ids) => { for (const id of ids) OPT.save('opt-video-' + id, { ...OPT.optimized(OPT.videoOf(id)), location: 'United States' }) }, ['Prem0000001', 'LostTribe01', 'NeverProp01', 'Maccabee001'])
    const go = async () => { logs.length = 0; await f.commands.optimize_list({ channelKey: UC, limit: 5, optimize: true }); return S.videos.find((v) => v.id === VID) }
    await go()
    assert.equal(db()[UC][VID].tries, 1, JSON.stringify(db()[UC][VID]))
    await go()
    assert.equal(db()[UC][VID].tries, 2)
    const v = await go()
    assert.deepEqual([v.status, v.missing], ['done', []])
    assert.match(v.note, /Đã thử 2 lần.*Quét lại/)
    assert(!logs.some((l) => /tối ưu luôn/.test(l)), logs.join('\n'))
    await f.commands.optimize_rescan({ channelKey: UC, id: VID })
    assert.equal(S.videos.find((x) => x.id === VID).status, 'new')
    assert.equal(db()[UC][VID].tries, 0)
  }],

  ['tinh nang: "Quét và tối ưu" xong thi bo khoi hang cho tu toi uu (nhat ky that 25/12: 4 phut sau lam lai)', async ({ page, urls, tmp }) => {
    const logs = []
    const { ctx, f, S } = featureCtx(page, urls, tmp, logs)
    const t = { ...KEEP, remix: 'none', like: true, comment: '{tieu_de}' }
    f.commands.optimize_template_save({ channelKey: UC, template: t })
    ctx.afterUpload({ videoId: VID, title: TITLE, tpl: t, channelId: UC })
    assert.equal(S.pending.length, 1)
    await f.commands.optimize_list({ channelKey: UC, limit: 5, optimize: true })
    assert.equal(S.pending.length, 0, logs.join('\n'))
    assert.equal(await f.processPending(Date.now() + 16 * 60e3), 0)
  }],
)
