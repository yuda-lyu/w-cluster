/* eslint-disable no-new-wrappers */
import assert from 'assert'
import pamMedoids, { pamSwap, distMatrixOf } from '../src/pamMedoids.mjs'
import { pam, pam_build, fastpam1 } from '../src/k-medoids/index.mjs'


//確定性PRNG(mulberry32), 使測試資料可重現
function mulberry32(a) {
    return function() {
        a |= 0
        a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

//隨機點(d維, 座標[0, 1))之歐氏距離函數與方陣
function randPoints(n, d, seed) {
    let rnd = mulberry32(seed)
    let pts = Array.from({ length: n }, () => Array.from({ length: d }, () => rnd()))
    let fd = (i, j) => Math.sqrt(pts[i].reduce((s, v, t) => s + (v - pts[j][t]) ** 2, 0))
    let M = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : fd(i, j))))
    return { pts, fd, M }
}

//costOf, 中心集之總距離(各點取最近之中心; 對照基準, 與受測函數無共用)
function costOf(M, meds) {
    let c = 0
    for (let o = 0; o < M.length; o++) {
        c += Math.min(...meds.map((m) => M[o][m]))
    }
    return c
}

//combos, 0..n-1 取 k 之全部組合
function combos(n, k) {
    let out = []
    let rec = (start, cur) => {
        if (cur.length === k) {
            out.push(cur.slice())
            return
        }
        for (let i = start; i < n; i++) {
            cur.push(i)
            rec(i + 1, cur)
            cur.pop()
        }
    }
    rec(0, [])
    return out
}

//naivePam, 原始 PAM 之對照實作(BUILD 依定義逐候選算總距離; SWAP 對每組〔中心位置 i, 非中心 c〕重算交換後之總距離; 取降最多者, 同分取 c 小、再取 i 小; 降幅 ≤ tol 停)
function naivePam(M, k, tol = 1e-12) {
    let n = M.length
    let meds = []
    for (let t = 0; t < k; t++) {
        let best = -1
        let bestC = Infinity
        for (let c = 0; c < n; c++) {
            if (meds.includes(c)) {
                continue
            }
            let v = costOf(M, meds.concat([c]))
            if (v < bestC) {
                bestC = v
                best = c
            }
        }
        meds.push(best)
    }
    return naiveSwap(M, meds, tol)
}

//naiveSwap, 由指定之起始中心做 SWAP 之對照實作; back 表示曾有換出之中心其後又換回
function naiveSwap(M, start, tol = 1e-12) {
    let n = M.length
    let k = start.length
    let meds = start.slice()
    let removed = new Set()
    let back = false
    let iters = 0
    for (;;) {
        let cur = costOf(M, meds)
        let bestD = 0
        let bi = -1
        let bc = -1
        for (let c = 0; c < n; c++) {
            if (meds.includes(c)) {
                continue
            }
            for (let i = 0; i < k; i++) {
                let m2 = meds.slice()
                m2[i] = c
                let d = costOf(M, m2) - cur
                if (d < bestD) {
                    bestD = d
                    bi = i
                    bc = c
                }
            }
        }
        if (bi < 0 || -bestD <= tol) { //降幅 ≤ tol 即停
            break
        }
        back = back || removed.has(bc)
        removed.add(meds[bi])
        meds[bi] = bc
        iters++
    }
    return { meds, cost: costOf(M, meds), iters, back }
}


describe(`pamMedoids: 對照解`, function() {

    this.timeout(120000)

    it(`k = 1 與窮舉之最佳解相同(BUILD 之第 1 個中心即最佳); 各 k 之總距離不低於窮舉之最佳解(n ≤ 9, 40 組隨機資料)`, function() {
        let nOpt = 0
        let nAll = 0
        for (let seed = 1; seed <= 40; seed++) {
            let n = 5 + (seed % 5)
            let { fd, M } = randPoints(n, 2, seed)
            for (let k = 1; k <= Math.min(4, n); k++) {
                let r = pamMedoids(n, fd, k)
                let opt = Math.min(...combos(n, k).map((cb) => costOf(M, cb)))
                assert.strict.ok(r.cost >= opt - 1e-12, `seed ${seed} k ${k}`)
                if (k === 1) {
                    assert.strict.ok(Math.abs(r.cost - opt) <= 1e-12, `seed ${seed} k 1`)
                }
                nAll++
                if (Math.abs(r.cost - opt) <= 1e-12) {
                    nOpt++
                }
            }
        }
        //對照解本身之鑑別力: 窮舉之最佳解確實會比 PAM 好(否則上列之「不低於」不構成檢查)—— 以只做 BUILD(maxIter 0)之結果驗之
        let worse = 0
        for (let seed = 1; seed <= 40; seed++) {
            let n = 5 + (seed % 5)
            let { fd, M } = randPoints(n, 2, seed)
            let r0 = pamMedoids(n, fd, Math.min(3, n), { maxIter: 0 })
            let opt = Math.min(...combos(n, Math.min(3, n)).map((cb) => costOf(M, cb)))
            if (r0.cost > opt + 1e-12) {
                worse++
            }
        }
        assert.strict.ok(worse > 0)
        assert.strict.ok(nOpt > 0 && nOpt <= nAll)
    })

    it(`結果為區域最佳: 任一〔中心, 非中心〕之單一交換皆不使總距離降超過 tol(n = 30, 10 組 x k = 2 ~ 6)`, function() {
        for (let seed = 101; seed <= 110; seed++) {
            let n = 30
            let { fd, M } = randPoints(n, 3, seed)
            for (let k = 2; k <= 6; k++) {
                let r = pamMedoids(n, fd, k)
                assert.strict.ok(Math.abs(r.cost - costOf(M, r.medoids)) <= 1e-9)
                for (let c = 0; c < n; c++) {
                    if (r.medoids.includes(c)) {
                        continue
                    }
                    for (let i = 0; i < k; i++) {
                        let m2 = r.medoids.slice()
                        m2[i] = c
                        assert.strict.ok(costOf(M, m2) - r.cost > -1e-9, `seed ${seed} k ${k} c ${c} i ${i}`)
                    }
                }
            }
        }
    })

    it(`與原始 PAM 之逐候選重算之對照實作(naivePam)之中心(含次序)、總距離與交換次數相同(n = 25, 12 組 x k = 1 ~ 5)`, function() {
        for (let seed = 201; seed <= 212; seed++) {
            let n = 25
            let { fd, M } = randPoints(n, 2, seed)
            for (let k = 1; k <= 5; k++) {
                let r = pamMedoids(n, fd, k)
                let q = naivePam(M, k)
                assert.strict.deepStrictEqual(r.medoids, q.meds, `seed ${seed} k ${k}`)
                assert.strict.ok(Math.abs(r.cost - q.cost) <= 1e-9)
                assert.strict.strictEqual(r.iters, q.iters)
            }
        }
    })

    it(`整數距離(和為精確值, 同分極多)時與 naivePam 之中心(含次序)、交換次數、總距離與指派逐一相同: 驗各處同分取序號小者`, function() {
        let nSwapped = 0
        for (let seed = 1; seed <= 400; seed++) {
            let n = 3 + (seed % 9)
            let hi = [2, 3, 6][seed % 3] //距離值域 0 ~ hi-1
            let rnd = mulberry32(seed)
            let M = Array.from({ length: n }, () => new Array(n).fill(0))
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    M[i][j] = M[j][i] = Math.floor(rnd() * hi)
                }
            }
            for (let k = 1; k <= Math.min(4, n); k++) {
                let r = pamMedoids(n, (i, j) => M[i][j], k)
                let q = naivePam(M, k)
                assert.strict.deepStrictEqual(r.medoids, q.meds, `seed ${seed} k ${k}`)
                assert.strict.strictEqual(r.iters, q.iters, `seed ${seed} k ${k}`)
                assert.strict.strictEqual(r.cost, q.cost, `seed ${seed} k ${k}`)
                assert.strict.deepStrictEqual(r.assign, M.map((row) => {
                    let ds = q.meds.map((m) => row[m])
                    return ds.indexOf(Math.min(...ds))
                }), `seed ${seed} k ${k}`)
                if (r.iters > 0) {
                    nSwapped++
                }
            }
        }
        assert.strict.ok(nSwapped > 50) //前提: 本資料確實走到 SWAP, 否則 SWAP 之同分規則未驗到
    })

    it(`SWAP 由任意之起始中心(pamSwap)與 naiveSwap 之中心(含次序)、交換次數、總距離相同; 換出之中心其後可再換回(整數距離, 2000 組)`, function() {
        let nBack = 0
        for (let seed = 1; seed <= 2000; seed++) {
            let rnd = mulberry32(5000 + seed)
            let n = 6 + (seed % 9)
            let k = 2 + (seed % 3)
            let M = Array.from({ length: n }, () => new Array(n).fill(0))
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    M[i][j] = M[j][i] = Math.floor(rnd() * 50)
                }
            }
            let ids = Array.from({ length: n }, (_, i) => i)
            let start = ids.map((i) => ({ i, r: rnd() })).sort((a, b) => a.r - b.r).slice(0, k).map((v) => v.i)
            let r = pamSwap(distMatrixOf(ids, (i, j) => M[i][j]), n, start, 100000, 1e-12)
            let q = naiveSwap(M, start)
            assert.strict.deepStrictEqual(r.med, q.meds, `seed ${seed}`)
            assert.strict.strictEqual(r.iters, q.iters, `seed ${seed}`)
            assert.strict.strictEqual(r.cost, q.cost, `seed ${seed}`)
            if (q.back) {
                nBack++
            }
        }
        assert.strict.ok(nBack > 0) //前提: 本資料確實出現「換出後又換回」, 否則換出之中心之標記未驗到
    })

    it(`外部套件之對照: 與內附 k-medoids(rust-kmedoids 之移植)之 pam、pam_build + fastpam1 於一般位置之資料上中心集合與總距離相同(n = 40, 8 組 x k = 2 ~ 6)`, function() {
        for (let seed = 301; seed <= 308; seed++) {
            let n = 40
            let { fd, M } = randPoints(n, 4, seed)
            for (let k = 2; k <= 6; k++) {
                let r = pamMedoids(n, fd, k)
                let a = pam(M, k, 100000)
                let b = pam_build(M, k)
                let medB = b.meds.slice()
                let rb = fastpam1(M, medB, 100000)
                let sorted = (x) => x.slice().sort((u, v) => u - v)
                assert.strict.deepStrictEqual(sorted(r.medoids), sorted(a.meds), `pam seed ${seed} k ${k}`)
                assert.strict.deepStrictEqual(sorted(r.medoids), sorted(medB), `fastpam1 seed ${seed} k ${k}`)
                assert.strict.ok(Math.abs(r.cost - a.loss) <= 1e-9)
                assert.strict.ok(Math.abs(r.cost - rb.loss) <= 1e-9)
            }
        }
    })

    it(`assign 為各點最近之中心於 medoids 之位置(同距取位置小者); 中心自身歸於自己`, function() {
        let { fd, M } = randPoints(50, 2, 401)
        let r = pamMedoids(50, fd, 5)
        for (let o = 0; o < 50; o++) {
            let ds = r.medoids.map((m) => M[o][m])
            let mn = Math.min(...ds)
            assert.strict.strictEqual(r.assign[o], ds.indexOf(mn))
        }
        r.medoids.forEach((m, i) => {
            assert.strict.strictEqual(r.assign[m], i)
        })
        assert.strict.ok(Array.isArray(r.medoids) && Array.isArray(r.assign))
    })

})


describe(`pamMedoids: 退化與對抗案例`, function() {

    it(`全部點相同(距離皆 0): 恰取 k 個中心(0 ~ k-1)、全歸於第 1 個中心、總距離 0、無交換(k = 1、3、n)`, function() {
        let n = 7
        for (let k of [1, 3, n]) {
            let r = pamMedoids(n, () => 0, k)
            assert.strict.deepStrictEqual(r.medoids, Array.from({ length: k }, (_, i) => i))
            assert.strict.deepStrictEqual(r.assign, new Array(n).fill(0))
            assert.strict.strictEqual(r.cost, 0)
            assert.strict.strictEqual(r.iters, 0)
        }
    })

    it(`重複點多於群數: 仍恰取 k 個中心(內附 pam_build 於增益 ≤ 0 時提前停而少於 k 個 —— 對照其差異)`, function() {
        //3 個相異之位置, 各重複 3 次; k = 4 ⇒ 第 4 個中心之增益為 0
        let xs = [0, 0, 0, 5, 5, 5, 9, 9, 9]
        let fd = (i, j) => Math.abs(xs[i] - xs[j])
        let r = pamMedoids(xs.length, fd, 4)
        assert.strict.strictEqual(r.medoids.length, 4)
        assert.strict.strictEqual(new Set(r.medoids).size, 4)
        assert.strict.strictEqual(r.cost, 0)
        let M = xs.map((a) => xs.map((b) => Math.abs(a - b)))
        let b = pam_build(M, 4)
        assert.strict.ok(b.meds.length < 4)
    })

    it(`k = 1: 中心 = 距離和最小之點, 同分取序號小者`, function() {
        //0、1、2、3 之環狀等距(每點之距離和皆相同) ⇒ 取 0
        let r = pamMedoids(4, () => 1, 1)
        assert.strict.deepStrictEqual(r.medoids, [0])
        //一直線: 中位數之點
        let xs = [5, 1, 3, 9, 7]
        let r2 = pamMedoids(xs.length, (i, j) => Math.abs(xs[i] - xs[j]), 1)
        assert.strict.deepStrictEqual(r2.medoids, [0])
        assert.strict.strictEqual(r2.cost, 4 + 2 + 4 + 2)
    })

    it(`極小之距離(1e-20): BUILD 之第 1 個中心仍為距離和最小者`, function() {
        let xs = [0, 1e-20, 2e-20]
        let r = pamMedoids(3, (i, j) => Math.abs(xs[i] - xs[j]), 1)
        assert.strict.deepStrictEqual(r.medoids, [1])
        assert.strict.strictEqual(r.cost, 2e-20)
    })

    it(`k = n: 每點皆為中心、總距離 0、各點歸於自身`, function() {
        let { fd } = randPoints(6, 2, 501)
        let r = pamMedoids(6, fd, 6)
        assert.strict.deepStrictEqual(r.medoids.slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5])
        assert.strict.strictEqual(r.cost, 0)
        r.medoids.forEach((m, i) => {
            assert.strict.strictEqual(r.assign[m], i)
        })
    })

    it(`距離同分: 全部距離皆 1 時 BUILD 依序號取、不交換; 各點歸於位置小之中心`, function() {
        let r = pamMedoids(5, () => 1, 2)
        assert.strict.deepStrictEqual(r.medoids, [0, 1])
        assert.strict.deepStrictEqual(r.assign, [0, 1, 0, 0, 0])
        assert.strict.strictEqual(r.cost, 3)
        assert.strict.strictEqual(r.iters, 0)
    })

    it(`n = 1, k = 1: 唯一點為中心, funDist 不被呼叫`, function() {
        let calls = 0
        let r = pamMedoids(1, () => {
            calls++
            return 1
        }, 1)
        assert.strict.deepStrictEqual(r, { medoids: [0], assign: [0], cost: 0, iters: 0 })
        assert.strict.strictEqual(calls, 0)
    })

    it(`funDist 只以 i < j 呼叫、每對一次(對角不呼叫)`, function() {
        let seen = new Set()
        pamMedoids(6, (i, j) => {
            assert.strict.ok(i < j)
            let key = `${i},${j}`
            assert.strict.ok(!seen.has(key))
            seen.add(key)
            return Math.abs(i - j)
        }, 2)
        assert.strict.strictEqual(seen.size, 15)
    })

    it(`tol: 降幅 ≤ tol 即不交換; 尺度 1e-13 之距離於預設 tol 不交換、tol 0 交換; tol 2 不交換、0.5 交換`, function() {
        let xs = [0, 1, 2, 10, 11, 12]
        let fd = (i, j) => Math.abs(xs[i] - xs[j])
        let r0 = pamMedoids(6, fd, 2, { maxIter: 0 })
        assert.strict.deepStrictEqual(r0.medoids, [2, 4])
        assert.strict.strictEqual(r0.cost, 5)
        assert.strict.deepStrictEqual(pamMedoids(6, fd, 2).medoids, [1, 4])
        assert.strict.strictEqual(pamMedoids(6, fd, 2, { tol: 2 }).iters, 0)
        assert.strict.strictEqual(pamMedoids(6, fd, 2, { tol: 0.5 }).iters, 1)
        //邊界: 降幅恰為 1(總距離 5 -> 4) ⇒ tol 1 即停(降幅 ≤ tol), tol 0.999 照換
        assert.strict.strictEqual(pamMedoids(6, fd, 2, { tol: 1 }).iters, 0)
        assert.strict.strictEqual(pamMedoids(6, fd, 2, { tol: 0.999 }).iters, 1)
        let fs = (i, j) => Math.abs(xs[i] - xs[j]) * 1e-13
        assert.strict.deepStrictEqual(pamMedoids(6, fs, 2).medoids, [2, 4])
        assert.strict.deepStrictEqual(pamMedoids(6, fs, 2, { tol: 0 }).medoids, [1, 4])
    })

    it(`距離和超過浮點可表示範圍(各候選之和皆 Infinity)時拒收固定訊息, 不輸出無效之中心; 和仍有限之大距離照常`, function() {
        let msg = { message: 'invalid funDist: must return distances whose sum is finite' }
        for (let v of [1e308, Number.MAX_VALUE]) {
            assert.throws(() => pamMedoids(3, () => v, 1), msg)
            assert.throws(() => pamMedoids(4, () => v, 2), msg)
        }
        let r = pamMedoids(3, () => 8e307, 1)
        assert.strict.deepStrictEqual(r, { medoids: [0], assign: [0, 0, 0], cost: 1.6e308, iters: 0 })
    })

})


describe(`pamMedoids: 輸入檢測(固定訊息、不回顯值)`, function() {

    let secret = 'S3cr3t-Val'
    let fd = (i, j) => Math.abs(i - j)

    let throwsFixed = (fn, msg) => {
        assert.throws(fn, (e) => {
            assert.strict.strictEqual(e.message, msg)
            assert.strict.ok(!e.message.includes(secret))
            return true
        })
    }

    it(`n 須為正整數(數字或數字字串): 0、-1、1.5、NaN、Infinity、'x'、null、undefined、true、[]、BigInt、包裝物件拒收`, function() {
        for (let v of [0, -1, 1.5, NaN, Infinity, 'x', secret, null, undefined, true, [], 3n, new Number(3), '0x3']) {
            throwsFixed(() => pamMedoids(v, fd, 1), 'invalid n: must be a positive integer')
        }
        assert.strict.deepStrictEqual(pamMedoids('4', fd, '2'), pamMedoids(4, fd, 2))
        assert.strict.deepStrictEqual(pamMedoids(' 4 ', fd, 2.0), pamMedoids(4, fd, 2))
    })

    it(`funDist 須為函數`, function() {
        for (let v of [null, undefined, 1, secret, {}, []]) {
            throwsFixed(() => pamMedoids(3, v, 1), 'invalid funDist: must be a function')
        }
    })

    it(`k 須為 1 至 n 之整數: 0、n + 1(n < k)、1.5、'x' 等拒收`, function() {
        for (let v of [0, 4, -1, 1.5, NaN, 'x', secret, null, undefined, true, 3n]) {
            throwsFixed(() => pamMedoids(3, fd, v), 'invalid k: must be an integer from 1 to n')
        }
    })

    it(`funDist 之回傳須為非負之有限數(number): NaN、負數、Infinity、字串、null、undefined、包裝物件拒收, 訊息帶索引不帶值`, function() {
        for (let bad of [NaN, -1, -1e-300, Infinity, '1', secret, null, undefined, new Number(1), true, 1n]) {
            throwsFixed(() => pamMedoids(3, (i, j) => (i === 1 && j === 2 ? bad : 1), 1), 'invalid funDist(1, 2): must return a non-negative finite number')
        }
        //-0 與 0 視為有效
        assert.strict.strictEqual(pamMedoids(3, () => -0, 1).cost, 0)
    })

    it(`opt: maxIter、tol 為一般執行參數(K3): 無效即取預設、不拋錯; opt 非一般物件視為未給(無嚴格鍵); debug 為 true 時固定詞彙警告`, function() {
        let { fd: f2 } = randPoints(20, 2, 601)
        let base = pamMedoids(20, f2, 3)
        for (let v of [-1, 1.5, 'x', NaN, true, {}, [], secret]) {
            assert.strict.deepStrictEqual(pamMedoids(20, f2, 3, { maxIter: v }), base)
            assert.strict.deepStrictEqual(pamMedoids(20, f2, 3, { tol: v === 1.5 ? -1 : v }), base)
        }
        for (let o of [[], () => {}, new Date(), 'x', 5, null, undefined]) {
            assert.strict.deepStrictEqual(pamMedoids(20, f2, 3, o), base)
        }
        let msgs = []
        pamMedoids(20, f2, 3, { maxIter: secret, tol: -1, debug: true, funLog: (m) => msgs.push(m) })
        assert.strict.ok(msgs.includes('[w-cluster pamMedoids] invalid opt.maxIter: must be a non-negative integer, using default 100000'))
        assert.strict.ok(msgs.includes('[w-cluster pamMedoids] invalid opt.tol: must be a non-negative number, using default 1e-12'))
        assert.strict.ok(msgs.every((m) => !m.includes(secret)))
        //數字字串轉值使用(K4)
        assert.strict.deepStrictEqual(pamMedoids(6, (i, j) => Math.abs(i - j), 2, { maxIter: '0' }), pamMedoids(6, (i, j) => Math.abs(i - j), 2, { maxIter: 0 }))
    })

})
