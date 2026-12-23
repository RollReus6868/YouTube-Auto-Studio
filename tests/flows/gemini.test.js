// Bai kiem cho src/gemini-web.js (askOn / imageOn) voi trang Gemini gia tests/mock-yt/gemini
//   xvfb-run -a node tests/flows/run.js gemini
const assert = require('assert')
const fs = require('fs')
const { ask, imageOn, fullSizeUrl, withRetry, ERROR_TEXT_RE } = require('../../src/gemini-web')

// dat bien the trang gia + hang cau tra loi, chay fn, luon tra ve mac dinh
async function withMock(ctx, { flags = {}, queue = [] }, fn) {
  const s = ctx.mock.server
  s.geminiFlags = flags
  s.geminiQueue = queue.slice()
  s.geminiPrompts = []
  try { return await fn(`${ctx.mock.base}/gemini`) } finally { s.geminiFlags = {}; s.geminiQueue = [] }
}
const code = (c) => (e) => { assert.equal(e.code, c, `${e.code}: ${e.message}`); assert(/[ăâđêôơưàáạảãèéẹẻẽ]/i.test(e.message), `loi tieng Viet co dau: ${e.message}`); return true }

const ANSWER = [
  'Đoạn một, dòng A.\nDòng B của đoạn một.',
  'Đoạn hai có **chữ** thường.',
  '- mục một\n- mục hai',
  '```json\n{\n  "posts": [{ "type": "text", "text": "Xin chào {bạn}" }]\n}\n```',
  'Hết.',
].join('\n\n')

module.exports = [
  ['ask: nhieu doan + danh sach + JSON trong khoi code, chat moi, dung loi nhac', async (ctx) => {
    await withMock(ctx, { queue: [{ text: ANSWER }] }, async (base) => {
      const text = await ask(ctx.page, { prompt: 'Viết 1 bài.\nDòng hai của lời nhắc.', base, stableMs: 1200 })
      assert.equal(text, ANSWER)
      assert.equal(ctx.mock.server.geminiPrompts.length, 1)
      assert.equal(ctx.mock.server.geminiPrompts[0], 'Viết 1 bài.\nDòng hai của lời nhắc.')
      assert.match(ctx.page.url(), /\/gemini\/app\/[0-9a-f]+$/, 'sau khi gui dia chi doi sang /app/<id>')
      // khoi code giu nguyen -> lay duoc JSON
      const json = /```json\n([\s\S]*?)\n```/.exec(text)[1]
      assert.equal(JSON.parse(json).posts[0].text, 'Xin chào {bạn}')
      // lan hai: mo chat moi (khong doc nham cau tra loi cu)
      const again = await ask(ctx.page, { prompt: 'Câu hỏi thứ hai', base, stableMs: 800 })
      assert.equal(again, 'Echo: Câu hỏi thứ hai')
      assert(ctx.mock.hits.filter((h) => /^GET \/gemini\/app$/.test(h)).length >= 2, 'moi yeu cau mo /app moi')
    })
  }],
  ['ask: trang khong duoc ve (aria-busy + .pending ket, innerText rong) van doc duoc chu', async (ctx) => {
    await withMock(ctx, { flags: { pendingStuck: true }, queue: [{ text: ANSWER }] }, async (base) => {
      const text = await ask(ctx.page, { prompt: 'Thử trang kẹt', base, stableMs: 1200 })
      assert.equal(text, ANSWER)
      const st = await ctx.page.eval(() => {
        const md = document.querySelector('model-response message-content div.markdown')
        return { busy: md.getAttribute('aria-busy'), inner: md.querySelector('p').innerText, pending: md.querySelectorAll('span.pending').length }
      })
      assert.equal(st.busy, 'true', 'aria-busy van ket o true')
      assert.equal(st.inner.trim(), '', 'innerText rong nhu trang khong duoc ve')
      assert(st.pending > 0)
    })
  }],
  ['ask: loi nhac dai 20.000 ky tu nhieu dong, go du', async (ctx) => {
    const lines = []
    for (let i = 0; lines.join('\n').length < 20000; i++) lines.push(`Dòng ${i}: Kinh Thánh nói về đức tin, hy vọng và tình yêu — "quote" {json} <tag> & ký tự đặc biệt ✝️ ${i % 7 ? '' : '\t'}`)
    const prompt = lines.join('\n').slice(0, 20000)
    await withMock(ctx, { queue: [{ text: 'OK dài' }] }, async (base) => {
      const text = await ask(ctx.page, { prompt, base, stableMs: 800 })
      assert.equal(text, 'OK dài')
      const got = ctx.mock.server.geminiPrompts[0]
      const g = got.replace(/\s+/g, ''), w = prompt.replace(/\s+/g, '')
      let at = 0
      while (at < Math.min(g.length, w.length) && g[at] === w[at]) at++
      assert(g === w, `trang nhan du chu: nhan ${g.length}/${w.length}, khac tu ${at}: "${g.slice(Math.max(0, at - 30), at + 40)}" / "${w.slice(Math.max(0, at - 30), at + 40)}"`)
      assert(got.split('\n').length >= lines.length - 1, `giu xuong dong (${got.split('\n').length}/${lines.length})`)
    })
  }],
  ['chua dang nhap (nut Sign in) -> GEMINI_SIGNIN, khong gui loi nhac', async (ctx) => {
    await withMock(ctx, { flags: { signedOut: true } }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Xin chào', base }), code('GEMINI_SIGNIN'))
      assert.equal(ctx.mock.server.geminiPrompts.length, 0)
    })
  }],
  ['hop thoai chan (dieu khoan) -> GEMINI_BLOCKED', async (ctx) => {
    await withMock(ctx, { flags: { blockedDialog: true } }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Xin chào', base }), (e) => code('GEMINI_BLOCKED')(e) && /Privacy Notice/.test(e.message))
      assert.equal(ctx.mock.server.geminiPrompts.length, 0)
    })
  }],
  // Loi 0.7.0 tren may that: khung consent.google.com (iframe co dinh che ca trang) -> go vao o nhap "nhan 0/22990 ky tu"
  ['khung hoi dong y (iframe che trang), khong cho -> GEMINI_BLOCKED ro rang, khong go / gui gi', async (ctx) => {
    await withMock(ctx, { flags: { consentFrame: true } }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Xin chào', base }), (e) => code('GEMINI_BLOCKED')(e) && /hỏi đồng ý/.test(e.message) && !/nhận 0/.test(e.message))
      assert.equal(ctx.mock.server.geminiPrompts.length, 0)
      assert(!ctx.mock.server.geminiConsentOk, 'tool khong tu bam Tiep tuc')
    })
  }],
  ['khung hoi dong y + cho nguoi dung: bao mot lan, nguoi dung bam Tiep tuc trong khung -> chay tiep, tra loi dung', async (ctx) => {
    await withMock(ctx, { flags: { consentFrame: true }, queue: [{ text: 'Đã xong.' }] }, async (base) => {
      const asked = []
      const user = async () => {
        // "nguoi dung" bam Tiep tuc ben trong khung (frame khac nguon goc cung trang gia)
        const f = ctx.page.wc.mainFrame.frames.find((x) => /__consent/.test(x.url))
        await f.executeJavaScript("document.getElementById('ok').click()")
      }
      const text = await ask(ctx.page, { prompt: 'Viết một câu', base, stableMs: 800, waitUserMs: 20000, onWaitUser: (m) => { asked.push(m); setTimeout(() => user().catch((e) => asked.push(`LOI ${e.message}`)), 1500) } })
      assert.equal(text, 'Đã xong.')
      assert.equal(asked.length, 1, asked.join('\n'))
      assert(/hỏi đồng ý/.test(asked[0]) && /không tự chọn thay bạn/.test(asked[0]), asked[0])
      assert.equal(ctx.mock.server.geminiConsentOk, 1, 'chi nguoi dung bam')
      assert.deepEqual(ctx.mock.server.geminiPrompts, ['Viết một câu'])
    })
  }],
  ['khung hoi dong y + cho nguoi dung nhung khong ai xu ly -> GEMINI_BLOCKED sau thoi gian cho', async (ctx) => {
    await withMock(ctx, { flags: { consentFrame: true } }, async (base) => {
      const t0 = Date.now()
      await assert.rejects(ask(ctx.page, { prompt: 'Xin chào', base, waitUserMs: 2500 }), (e) => code('GEMINI_BLOCKED')(e) && /chưa được xử lý/.test(e.message))
      assert(Date.now() - t0 >= 2500)
      assert.equal(ctx.mock.server.geminiPrompts.length, 0)
    })
  }],
  ['hop thoai chan + cho nguoi dung: nguoi dung bam Continue -> chay tiep', async (ctx) => {
    await withMock(ctx, { flags: { blockedDialog: true }, queue: [{ text: 'Ổn.' }] }, async (base) => {
      const text = await ask(ctx.page, { prompt: 'Thử', base, stableMs: 800, waitUserMs: 20000, onWaitUser: () => setTimeout(() => ctx.page.eval(() => { document.querySelector('mat-dialog-container button').click() }), 1000) })
      assert.equal(text, 'Ổn.')
    })
  }],
  // Loi 0.7.0 tren may that: goi y "Giao viec can lam" (lop nen trong suot) -> bao nham "hop thoai chan (lop phu che o nhap)"
  ...[['luc mo trang', {}], ['chi tat duoc bang bam nen', { tooltipSticky: true }], ['hien giua luc tra loi', { tooltipDelay: 1500, slow: 1200 }]].map(([name, more]) => [
    `goi y nho (gem-discovery-tooltip) ${name} -> tu tat, khong bao chan`, async (ctx) => {
      await withMock(ctx, { flags: { discoveryTooltip: true, ...more }, queue: [{ text: 'Câu trả lời.' }] }, async (base) => {
        const text = await ask(ctx.page, { prompt: 'Viết đi', base, stableMs: 1500 })
        assert.equal(text, 'Câu trả lời.')
        assert.deepEqual(ctx.mock.server.geminiPrompts, ['Viết đi'])
      })
    }]),
  ['het luot -> GEMINI_LIMIT (bien the limit va cau tra loi bao het luot)', async (ctx) => {
    await withMock(ctx, { flags: { limit: true } }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Viết bài', base, stableMs: 800 }), (e) => code('GEMINI_LIMIT')(e) && /reached your limit/.test(e.message))
    })
    await withMock(ctx, { queue: [{ error: 'limit' }] }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Viết bài', base, stableMs: 800 }), code('GEMINI_LIMIT'))
    })
    // bai viet dai co chu "limit" KHONG bi coi la het luot
    const long = `${'Faith has no limit when you reached the limit of your strength. '.repeat(40)}`.trim()
    await withMock(ctx, { queue: [{ text: long }] }, async (base) => {
      assert.equal(await ask(ctx.page, { prompt: 'Viết bài dài', base, stableMs: 800 }), long)
    })
  }],
  ['nguoi dung bam Dung -> GEMINI_STOPPED, bam nut Stop response cua Gemini', async (ctx) => {
    await withMock(ctx, { flags: { slow: 4000 } }, async (base) => {
      const t0 = Date.now()
      let stopAt = 0
      const shouldStop = () => { if (!stopAt && ctx.mock.server.geminiPrompts.length) stopAt = Date.now() + 500; return stopAt && Date.now() > stopAt }
      await assert.rejects(ask(ctx.page, { prompt: 'Viết chậm', base, shouldStop }), code('GEMINI_STOPPED'))
      assert(Date.now() - t0 < 4000, 'dung ngay, khong cho het cau tra loi')
      await new Promise((r) => setTimeout(r, 300))
      assert(ctx.mock.events.some((e) => e.type === 'gemini-stop'), 'da bam Stop response')
    })
    // dung truoc khi bat dau: khong mo trang
    await assert.rejects(ask(ctx.page, { prompt: 'x', base: `${ctx.mock.base}/gemini`, shouldStop: () => true }), code('GEMINI_STOPPED'))
  }],
  ['qua gio -> GEMINI_TIMEOUT; tra loi rong -> GEMINI_EMPTY', async (ctx) => {
    await withMock(ctx, { flags: { slow: 6000 } }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Rất chậm', base, timeoutMs: 3500 }), code('GEMINI_TIMEOUT'))
    })
    await withMock(ctx, { queue: [{ text: '' }] }, async (base) => {
      await assert.rejects(ask(ctx.page, { prompt: 'Trả lời rỗng', base, emptyMs: 1500 }), code('GEMINI_EMPTY'))
    })
  }],
  ['image: luu anh dung byte bang cookie cua phien', async (ctx) => {
    await withMock(ctx, { queue: [{ image: true }] }, async (base) => {
      const r = await imageOn(ctx.page, { prompt: 'Vẽ một ngọn hải đăng', dir: ctx.tmp, base, stableMs: 800 })
      assert.equal(r.mime, 'image/png')
      assert.match(r.file, /\.png$/)
      assert(r.file.startsWith(ctx.tmp))
      assert(fs.readFileSync(r.file).equals(ctx.mock.server.geminiImages[1]), 'dung byte anh')
      const hits = ctx.mock.server.geminiImgHits.filter((h) => h.n === 1)
      assert(hits.length >= 2 && hits.every((h) => h.cookie), 'tool tai anh kem cookie cua phien')
    })
  }],
  ['image: anh blob: da thu hoi + CSP chan fetch(blob:) (Failed to fetch o trang that) -> doc tu the img da ve', async (ctx) => {
    await withMock(ctx, { flags: { blobImage: true }, queue: [{ image: true }] }, async (base) => {
      const r = await imageOn(ctx.page, { prompt: 'Vẽ một ngọn hải đăng', dir: ctx.tmp, base, stableMs: 800 })
      assert.equal(r.mime, 'image/png')
      const { nativeImage } = require('electron')
      const got = nativeImage.createFromPath(r.file)
      const imgs = ctx.mock.server.geminiImages
      const want = nativeImage.createFromBuffer(imgs[Object.keys(imgs).length]) // anh moi nhat (bai truoc cung tao anh)
      assert.deepEqual(got.getSize(), { width: 1024, height: 1024 }, 'anh du co goc')
      assert(got.toBitmap().equals(want.toBitmap()), 'dung diem anh')
    })
  }],
  ['image: chua dang nhap ("Are you signed in?") -> GEMINI_SIGNIN; chi co chu -> loi kem chu', async (ctx) => {
    await withMock(ctx, { queue: [{ error: 'signin' }] }, async (base) => {
      await assert.rejects(imageOn(ctx.page, { prompt: 'Vẽ ảnh', dir: ctx.tmp, base, stableMs: 800 }), (e) => code('GEMINI_SIGNIN')(e) && /Are you signed in/.test(e.message))
    })
    await withMock(ctx, { queue: [{ text: 'Tôi không thể vẽ ảnh này.' }] }, async (base) => {
      await assert.rejects(imageOn(ctx.page, { prompt: 'Vẽ ảnh', dir: ctx.tmp, base, stableMs: 300 }), (e) => code('GEMINI_EMPTY')(e) && /Tôi không thể vẽ ảnh này/.test(e.message))
    })
  }],
  ['fullSizeUrl: anh googleusercontent lay co goc', async () => {
    assert.equal(fullSizeUrl('https://lh3.googleusercontent.com/gg/AbC-12_x=s1024-rj'), 'https://lh3.googleusercontent.com/gg/AbC-12_x=s0')
    assert.equal(fullSizeUrl('https://lh3.googleusercontent.com/gg/AbC'), 'https://lh3.googleusercontent.com/gg/AbC=s0')
    assert.equal(fullSizeUrl('http://127.0.0.1:5/gemini/__img/1.png'), 'http://127.0.0.1:5/gemini/__img/1.png')
  }],
  ['Gemini bao loi thay vi tra loi (that 20/12) -> GEMINI_ERROR, hoi lai trong chat moi thi duoc; mo ta that khong bi bat nham', async (ctx) => {
    const ERR = 'I encountered an error doing what you asked. Could you try again?'
    const seen = []
    await withMock(ctx, { queue: [{ text: ERR }, { text: 'Đoạn quá ngắn' }, { text: ANSWER }] }, async (base) => {
      const text = await withRetry(() => ask(ctx.page, { prompt: 'Viết mô tả', base, stableMs: 800, check: (t) => (t.length < 50 ? 'Gemini trả lời quá ngắn' : '') }),
        { waits: [100, 100], onRetry: (e, n) => seen.push(`${n} ${e.code} ${e.message}`) })
      assert.equal(text, ANSWER)
      assert.equal(ctx.mock.server.geminiPrompts.length, 3)
      assert.match(seen[0], /^2 GEMINI_ERROR .*encountered an error/)
      assert.match(seen[1], /^3 GEMINI_ERROR .*quá ngắn: "Đoạn quá ngắn"/)
    })
    await withMock(ctx, { queue: [{ text: ERR }, { image: true }] }, async (base) => {
      const r = await withRetry(() => imageOn(ctx.page, { prompt: 'Vẽ', dir: ctx.tmp, base, stableMs: 500 }), { waits: [100, 100] })
      assert(fs.existsSync(r.file))
    })
    for (const t of ['Đã xảy ra lỗi. Vui lòng thử lại.', 'Something went wrong. Please try again.', 'Sorry, something went wrong. Please try your request again.']) assert(ERROR_TEXT_RE.test(t), t)
    for (const t of ['In this video we study Job 42 and the God who restores.', 'Hôm nay chúng ta cùng tìm hiểu sách Gióp.']) assert(!ERROR_TEXT_RE.test(t), t)
  }],
  ['het luot / tu choi ve anh: khong hoi lai; treo khong ra chu: hoi lai mot lan', async (ctx) => {
    await withMock(ctx, { queue: [{ error: 'limit' }] }, async (base) => {
      await assert.rejects(withRetry(() => ask(ctx.page, { prompt: 'x', base, stableMs: 500 }), { waits: [10, 10] }), code('GEMINI_LIMIT'))
      assert.equal(ctx.mock.server.geminiPrompts.length, 1)
    })
    await withMock(ctx, { queue: [{ text: 'Tôi không thể vẽ ảnh này.' }] }, async (base) => {
      await assert.rejects(withRetry(() => imageOn(ctx.page, { prompt: 'x', dir: ctx.tmp, base, stableMs: 300 }), { waits: [10, 10] }), code('GEMINI_EMPTY'))
      assert.equal(ctx.mock.server.geminiPrompts.length, 1)
    })
    await withMock(ctx, { queue: [{ text: 'muộn', hang: 20000 }, { text: ANSWER }] }, async (base) => {
      assert.equal(await withRetry(() => ask(ctx.page, { prompt: 'x', base, stableMs: 500, timeoutMs: 6000 }), { waits: [10, 10] }), ANSWER)
    })
  }],
  ['o nhap khong nhan chu lan dau (that 20/12: 0/3169) -> tu go lai bang cach khac', async (ctx) => {
    await withMock(ctx, { flags: { dropInput: 1 }, queue: [{ text: ANSWER }] }, async (base) => {
      const prompt = 'Dòng một "trích dẫn" 🎬\n\nDòng ba: ' + 'chữ '.repeat(300)
      assert.equal(await ask(ctx.page, { prompt, base, stableMs: 800 }), ANSWER)
      assert.equal(ctx.mock.server.geminiPrompts[0].replace(/\s+/g, ''), prompt.replace(/\s+/g, ''))
    })
  }],
]
