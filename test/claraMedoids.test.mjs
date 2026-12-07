/* eslint-disable no-new-wrappers */
import assert from 'assert'
import claraMedoids, { uniformOf } from '../src/claraMedoids.mjs'
import pamMedoids from '../src/pamMedoids.mjs'
import phiBitset from '../src/phiBitset.mjs'


//確定性PRNG(mulberry32), 使測試資料可重現; 亦為 CLARA 之 seed 之定義(32 位元輸出 ÷ 2^32)之對照
function mulberry32(a) {
    return function() {
        a |= 0
        a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

function randPoints(n, d, seed) {
    let rnd = mulberry32(seed)
    let pts = Array.from({ length: n }, () => Array.from({ length: d }, () => rnd()))
    let fd = (i, j) => Math.sqrt(pts[i].reduce((s, v, t) => s + (v - pts[j][t]) ** 2, 0))
    return { pts, fd }
}

//refClara, CLARA 之對照實作(依 JSDoc 之抽樣定義另寫; 各組之中心以 pamMedoids 於子集上求之)
function refClara(n, fd, k, { seed, nSamples, sampleSize }) {
    let rand = mulberry32(seed)
    let perm = (m) => {
        let a = Array.from({ length: n }, (_, i) => i)
        for (let i = 0; i < m; i++) {
            let j = i + Math.floor(rand() * (n - i))
            let t = a[i]
            a[i] = a[j]
            a[j] = t
        }
        return a.slice(0, m)
    }
    let size = Math.min(sampleSize, n)
    let best = null
    let costs = []
    for (let t = 0; t < nSamples; t++) {
        let pick
        if (best === null) {
            pick = perm(size)
        }
        else {
            pick = best.meds.slice()
            for (let q of perm(n)) {
                if (pick.length >= size) {
                    break
                }
                if (!best.meds.includes(q)) {
                    pick.push(q)
                }
            }
        }
        let r = pamMedoids(size, (a, b) => fd(pick[a], pick[b]), k)
        let meds = r.medoids.map((m) => pick[m])
        let cost = 0
        let assign = []
        for (let a = 0; a < n; a++) {
            let ds = meds.map((m) => (m === a ? 0 : fd(a, m)))
            let mn = Math.min(...ds)
            assign.push(ds.indexOf(mn))
            cost += mn
        }
        costs.push(cost)
        if (best === null || cost < best.cost) {
            best = { meds, cost, assign, t }
        }
    }
    return { medoids: best.meds, cost: best.cost, assign: best.assign, bestSample: best.t, sampleCosts: costs }
}


describe(`claraMedoids: 對照解`, function() {

    this.timeout(120000)

    it(`與依定義另寫之 CLARA(refClara)之中心(含次序)、群號、各組總距離與最佳組相同(n = 120, 6 組 seed x k = 2 ~ 5, sampleSize 30, nSamples 4)`, function() {
        for (let s = 1; s <= 6; s++) {
            let { fd } = randPoints(120, 2, 700 + s)
            for (let k = 2; k <= 5; k++) {
                let opt = { seed: 17 * s + k, nSamples: 4, sampleSize: 30 }
                let r = claraMedoids(120, fd, k, opt)
                let q = refClara(120, fd, k, opt)
                assert.strict.deepStrictEqual(r.medoids, q.medoids, `s ${s} k ${k}`)
                assert.strict.deepStrictEqual(r.assign, q.assign)
                assert.strict.strictEqual(r.bestSample, q.bestSample)
                assert.strict.strictEqual(r.cost, q.cost)
                assert.strict.deepStrictEqual(r.sampleCosts, q.sampleCosts)
            }
        }
    })

    it(`sampleSize ≥ n 時即全體之 PAM: 總距離同 pamMedoids(誤差 ≤ 1e-9); nSamples 1 之中心 = 以第 1 組之排列(全體之一個排列)重排後之 pamMedoids 之中心(逐位; 同分時之取捨依排列之次序)`, function() {
        let nTieOrder = 0
        for (let s = 1; s <= 6; s++) {
            let n = 40
            let { fd } = randPoints(n, 3, 800 + s)
            //第 1 組之排列(部分 Fisher–Yates 抽 n 個 = 全排列; 與 refClara 同一定義)
            let rand = mulberry32(s)
            let perm = Array.from({ length: n }, (_, i) => i)
            for (let i = 0; i < n; i++) {
                let j = i + Math.floor(rand() * (n - i))
                let t = perm[i]
                perm[i] = perm[j]
                perm[j] = t
            }
            for (let k of [1, 3, 6]) {
                let p = pamMedoids(n, fd, k)
                let pp = pamMedoids(n, (a, b) => fd(perm[a], perm[b]), k)
                let r1 = claraMedoids(n, fd, k, { seed: s, nSamples: 1, sampleSize: n + 10 })
                assert.strict.deepStrictEqual(r1.medoids, pp.medoids.map((m) => perm[m]), `s ${s} k ${k}`)
                if (JSON.stringify(r1.medoids.slice().sort((a, b) => a - b)) !== JSON.stringify(p.medoids.slice().sort((a, b) => a - b))) {
                    nTieOrder++
                }
                for (let nSamples of [1, 2, 3]) {
                    let r = claraMedoids(n, fd, k, { seed: s, nSamples, sampleSize: n + 10 })
                    assert.strict.ok(Math.abs(r.cost - p.cost) <= 1e-9, `s ${s} k ${k} nSamples ${nSamples}`)
                }
            }
        }
        //同分之例確實出現(兩點之群: 兩點互為中心之總距離相同 ⇒ 中心依次序而異, 總距離相同), 上列「總距離相同」才不是空轉
        assert.strict.ok(nTieOrder > 0)
    })

    it(`cost = sampleCosts 之最小者(同分取先者)、sampleCosts[bestSample] = cost; sampleCosts、iters 各 nSamples 個(第 2 組起含當下最佳之中心由上列 refClara 之逐位比對驗)`, function() {
        let { fd } = randPoints(300, 2, 901)
        let r = claraMedoids(300, fd, 6, { seed: 3, nSamples: 8, sampleSize: 25 })
        assert.strict.strictEqual(r.sampleCosts.length, 8)
        assert.strict.strictEqual(r.iters.length, 8)
        assert.strict.strictEqual(r.cost, Math.min(...r.sampleCosts))
        assert.strict.strictEqual(r.sampleCosts.indexOf(r.cost), r.bestSample)
        assert.strict.strictEqual(r.sampleCosts[r.bestSample], r.cost)
    })

    it(`seed 可重現: 同 seed 逐位相同; 異 seed 之抽樣不同(n > sampleSize); 數字字串 '7' 同 7、-0 同 0`, function() {
        let { fd } = randPoints(200, 2, 1001)
        let a = claraMedoids(200, fd, 4, { seed: 7, sampleSize: 20 })
        assert.strict.deepStrictEqual(claraMedoids(200, fd, 4, { seed: 7, sampleSize: 20 }), a)
        assert.strict.deepStrictEqual(claraMedoids(200, fd, 4, { seed: '7', sampleSize: 20 }), a)
        assert.strict.deepStrictEqual(claraMedoids(200, fd, 4, { seed: -0, sampleSize: 20 }), claraMedoids(200, fd, 4, { seed: 0, sampleSize: 20 }))
        let diff = 0
        for (let sd = 8; sd < 14; sd++) {
            if (JSON.stringify(claraMedoids(200, fd, 4, { seed: sd, sampleSize: 20 }).sampleCosts) !== JSON.stringify(a.sampleCosts)) {
                diff++
            }
        }
        assert.strict.ok(diff > 0)
    })

    it(`seed 之均勻數即 mulberry32 之 32 位元輸出 ÷ 2^32(逐位相同); 給 seed 不取用 Math.random, 未給(含 null)則取用`, function() {
        for (let seed of [0, 1, -7, 123456789]) {
            let a = uniformOf(seed)
            let b = mulberry32(seed)
            for (let i = 0; i < 50; i++) {
                assert.strict.strictEqual(a(), b(), `seed ${seed} i ${i}`)
            }
        }
        let { fd } = randPoints(60, 2, 1002)
        let real = Math.random
        let used = 0
        let counted = (opt) => {
            used = 0
            claraMedoids(60, fd, 3, opt)
            return used
        }
        Math.random = () => {
            used++
            return real()
        }
        try {
            assert.strict.strictEqual(counted({ seed: 1, sampleSize: 20 }), 0)
            //第 1 組取 sampleSize 個亂數, 其後每組取 n 個(全排列)
            assert.strict.strictEqual(counted({ sampleSize: 20, nSamples: 3 }), 20 + 60 + 60)
            assert.strict.strictEqual(counted({ seed: null, sampleSize: 20, nSamples: 1 }), 20)
        }
        finally {
            Math.random = real
        }
    })

    it(`tol、nSamples 1 傳至各組: tol 大於任何降幅時各組皆不交換; nSamples 1 只抽 1 組`, function() {
        let { fd } = randPoints(120, 2, 1003)
        let a = claraMedoids(120, fd, 5, { seed: 1 })
        assert.strict.ok(a.iters.some((v) => v > 0)) //前提: 本資料於預設 tol 確有交換
        let b = claraMedoids(120, fd, 5, { seed: 1, tol: 1e9 })
        assert.strict.deepStrictEqual(b.iters, [0, 0, 0, 0, 0])
        let c = claraMedoids(120, fd, 5, { seed: 1, nSamples: 1 })
        assert.strict.deepStrictEqual(c.sampleCosts, [a.sampleCosts[0]])
        assert.strict.deepStrictEqual(c.iters, [a.iters[0]])
    })

    it(`以 phiBitset 之距離分群: 4 組相異之 0/1 型態(各 30 列, 少量翻位)之群與真值一致(純度 1)`, function() {
        let rnd = mulberry32(1103)
        let D = 200
        let bases = Array.from({ length: 4 }, () => Array.from({ length: D }, () => (rnd() < 0.2 ? 1 : 0)))
        let rows = []
        let truth = []
        for (let i = 0; i < 30; i++) {
            for (let g = 0; g < 4; g++) {
                let v = bases[g].slice()
                for (let f = 0; f < 8; f++) {
                    let p = Math.floor(rnd() * D)
                    v[p] = v[p] ? 0 : 1
                }
                rows.push(v)
                truth.push(g)
            }
        }
        let P = phiBitset(rows)
        let r = claraMedoids(rows.length, P.funDistIndex, 4, { seed: 1, sampleSize: 60 })
        let map = new Map()
        let ok = true
        r.assign.forEach((c, i) => {
            if (!map.has(c)) {
                map.set(c, truth[i])
            }
            if (map.get(c) !== truth[i]) {
                ok = false
            }
        })
        assert.strict.ok(ok)
        assert.strict.strictEqual(map.size, 4)
    })

})


describe(`claraMedoids: 退化與對抗案例`, function() {

    it(`全部點相同: 中心為第 1 組樣本之前 k 個、全歸於第 1 個中心、總距離 0`, function() {
        let r = claraMedoids(50, () => 0, 3, { seed: 1, sampleSize: 10, nSamples: 3 })
        assert.strict.strictEqual(r.medoids.length, 3)
        assert.strict.strictEqual(new Set(r.medoids).size, 3)
        assert.strict.ok(r.assign.every((a) => a === 0))
        assert.strict.strictEqual(r.cost, 0)
        assert.strict.strictEqual(r.bestSample, 0)
    })

    it(`k = 1、k = n、n = 1: 中心數恰為 k, k = n 之總距離 0`, function() {
        let { fd } = randPoints(9, 2, 1201)
        assert.strict.strictEqual(claraMedoids(9, fd, 1, { seed: 1 }).medoids.length, 1)
        let rn = claraMedoids(9, fd, 9, { seed: 1, sampleSize: 9 })
        assert.strict.deepStrictEqual(rn.medoids.slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8])
        assert.strict.strictEqual(rn.cost, 0)
        assert.strict.deepStrictEqual(claraMedoids(1, fd, 1, { seed: 1 }), { medoids: [0], assign: [0], cost: 0, bestSample: 0, sampleCosts: [0, 0, 0, 0, 0], iters: [0, 0, 0, 0, 0] })
    })

    it(`距離同分(全部 1): 各點歸於位置小之中心, 總距離 = n − k`, function() {
        let r = claraMedoids(20, () => 1, 4, { seed: 2, sampleSize: 8 })
        assert.strict.strictEqual(r.cost, 16)
        r.assign.forEach((a, i) => {
            let pos = r.medoids.indexOf(i)
            assert.strict.strictEqual(a, pos >= 0 ? pos : 0)
        })
    })

    it(`sampleSize 大於 n 取 n; 小於 k 或無效取預設 40 + 2k; nSamples 無效取預設 5`, function() {
        let { fd } = randPoints(100, 2, 1301)
        let def = claraMedoids(100, fd, 3, { seed: 5 })
        for (let v of [2, 0, -1, 1.5, 'x', true, NaN]) {
            assert.strict.deepStrictEqual(claraMedoids(100, fd, 3, { seed: 5, sampleSize: v }), def)
        }
        assert.strict.deepStrictEqual(claraMedoids(100, fd, 3, { seed: 5, sampleSize: 46 }), def)
        assert.strict.deepStrictEqual(claraMedoids(100, fd, 3, { seed: 5, sampleSize: 500 }), claraMedoids(100, fd, 3, { seed: 5, sampleSize: 100 }))
        for (let v of [0, -1, 1.5, 'x', true]) {
            assert.strict.deepStrictEqual(claraMedoids(100, fd, 3, { seed: 5, nSamples: v }), def)
        }
        assert.strict.strictEqual(def.sampleCosts.length, 5)
    })

    it(`距離和超過浮點可表示範圍時拒收固定訊息: 樣本內溢位(sampleSize 3)與僅全體指派時溢位(sampleSize 2)兩路`, function() {
        let msg = { message: 'invalid funDist: must return distances whose sum is finite' }
        assert.throws(() => claraMedoids(10, () => 1e308, 1, { seed: 1, sampleSize: 3 }), msg)
        //樣本只有 2 點時樣本內之和有限(1e308), 全體 9 個 1e308 之和溢位
        assert.throws(() => claraMedoids(10, () => 1e308, 1, { seed: 1, sampleSize: 2 }), msg)
        assert.strict.strictEqual(claraMedoids(3, () => 8e307, 1, { seed: 1, sampleSize: 2 }).cost, 1.6e308)
    })

    it(`funDist 只以 i ≠ j 呼叫; 回傳無效拋錯帶索引不帶值`, function() {
        claraMedoids(30, (i, j) => {
            assert.strict.notStrictEqual(i, j)
            return Math.abs(i - j)
        }, 3, { seed: 1, sampleSize: 10 })
        let secret = 'S3cr3t-Val'
        for (let bad of [NaN, -1, Infinity, secret, null, undefined, new Number(1)]) {
            assert.throws(() => claraMedoids(10, () => bad, 2, { seed: 1 }), (e) => {
                assert.strict.match(e.message, /^invalid funDist\(\d+, \d+\): must return a non-negative finite number$/)
                assert.strict.ok(!e.message.includes(secret))
                return true
            })
        }
    })

})


describe(`claraMedoids: 輸入檢測(固定訊息、不回顯值)`, function() {

    let secret = 'S3cr3t-Val'
    let fd = (i, j) => Math.abs(i - j)
    let throwsFixed = (fn, msg) => {
        assert.throws(fn, (e) => {
            assert.strict.strictEqual(e.message, msg)
            assert.strict.ok(!e.message.includes(secret))
            return true
        })
    }

    it(`n、funDist、k 之檢測同 pamMedoids(空輸入 n = 0、n < k 拒收)`, function() {
        throwsFixed(() => claraMedoids(0, fd, 1), 'invalid n: must be a positive integer')
        throwsFixed(() => claraMedoids(secret, fd, 1), 'invalid n: must be a positive integer')
        throwsFixed(() => claraMedoids(3, secret, 1), 'invalid funDist: must be a function')
        throwsFixed(() => claraMedoids(3, fd, 4), 'invalid k: must be an integer from 1 to n')
        throwsFixed(() => claraMedoids(3, fd, 0), 'invalid k: must be an integer from 1 to n')
    })

    it(`seed 為嚴格鍵(決定可重現性): 給了而非安全整數即拒(1.5、'x'、NaN、Infinity、true、{}、[]、BigInt、包裝物件、存取器拋錯); null、undefined 為未給`, function() {
        for (let v of [1.5, 'x', secret, NaN, Infinity, true, {}, [], 3n, new Number(3), 2 ** 53, '0x10']) {
            throwsFixed(() => claraMedoids(10, fd, 2, { seed: v }), 'invalid opt.seed: must be a safe integer')
        }
        let o = {}
        Object.defineProperty(o, 'seed', {
            get() {
                throw new Error(secret)
            },
            enumerable: true,
        })
        throwsFixed(() => claraMedoids(10, fd, 2, o), 'invalid opt.seed: must be a safe integer')
        for (let v of [null, undefined]) {
            assert.strict.strictEqual(claraMedoids(10, fd, 2, { seed: v }).medoids.length, 2)
        }
    })

    it(`opt 非一般物件拒收(有嚴格鍵之入口, V4丙); undefined、null 視為未給`, function() {
        for (let o of [[], () => {}, new Date(), 'x', 5, true]) {
            throwsFixed(() => claraMedoids(10, fd, 2, o), 'invalid opt: must be a readable object')
        }
        assert.strict.strictEqual(claraMedoids(10, fd, 2, null).medoids.length, 2)
        assert.strict.strictEqual(claraMedoids(10, fd, 2, undefined).medoids.length, 2)
    })

    it(`debug 為 true 時一般執行參數之無效值以固定詞彙警告(不含值)`, function() {
        let msgs = []
        claraMedoids(10, fd, 2, { seed: 1, nSamples: secret, sampleSize: 1, debug: true, funLog: (m) => msgs.push(m) })
        assert.strict.ok(msgs.includes('[w-cluster claraMedoids] invalid opt.nSamples: must be a positive integer, using default 5'))
        assert.strict.ok(msgs.includes('[w-cluster claraMedoids] invalid opt.sampleSize: must be an integer not smaller than k, using default 44'))
        assert.strict.ok(msgs.every((m) => !m.includes(secret)))
    })

})
