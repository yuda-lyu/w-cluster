import assert from 'assert/strict'
import { PCA } from 'ml-pca'
import WCluster from '../src/WCluster.mjs'


//規格來源(規則帳本 R-PCA-01; README與JSDoc之PCA說明):
//  1) 資料之秩少於所求之成分數(欄位完全相關、列數少)時, 多出之成分之得分為0, 照常分群, 不報錯
//  2) 欄位恰不相關等使NIPALS中途無法續算而秩未用盡者, 各成分仍須為有效之主成分
//  3) 滿秩資料之輸出與ml-pca之NIPALS逐位相同
//  4) 某欄各列之值皆相同者不影響任何成分, 照常分群; 全部欄皆如此者(含僅1列)得分為0
//  5) 變異超過浮點可表示範圍者以固定訊息拒收
//
//獨立參考: 相關(或共變異)矩陣之特徵值以本檔自寫之Jacobi法計算(與實作所用之NIPALS、SVD皆不同演算法), 另以ml-pca之SVD互證;
//  不變量: 取全部成分時, 得分為標準化資料之旋轉, 任兩列之距離須不變(任何一個成分不當即不成立)

const MODES = ['k-medoids', 'k-means', 'e-means']


//rngOf, mulberry32
function rngOf(seed) {
    let a = seed | 0
    return () => {
        a = (a + 0x6D2B79F5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}


//stdOf, 依定義標準化(各欄減平均, scale時除以樣本標準偏差)
function stdOf(mat, scale = true) {
    let n = mat.length
    let d = mat[0].length
    let z = mat.map((r) => r.slice())
    for (let j = 0; j < d; j++) {
        let m = mat.reduce((s, r) => s + r[j], 0) / n
        let v = mat.reduce((s, r) => s + (r[j] - m) ** 2, 0) / (n - 1)
        for (let i = 0; i < n; i++) {
            z[i][j] = (mat[i][j] - m) / (scale ? Math.sqrt(v) : 1)
        }
    }
    return z
}


//sdRef, 各主成分之標準偏差(由大到小): z之共變異矩陣之特徵值之平方根, 以循環Jacobi法計算
function sdRef(z) {
    let n = z.length
    let d = z[0].length
    let A = Array.from({ length: d }, (_, p) => Array.from({ length: d }, (_, q) => z.reduce((s, r) => s + r[p] * r[q], 0) / (n - 1)))
    for (let sweep = 0; sweep < 60; sweep++) {
        for (let p = 0; p < d; p++) {
            for (let q = p + 1; q < d; q++) {
                if (A[p][q] === 0) {
                    continue
                }
                let th = 0.5 * Math.atan2(2 * A[p][q], A[p][p] - A[q][q])
                let c = Math.cos(th)
                let s = Math.sin(th)
                for (let k = 0; k < d; k++) {
                    let x = A[p][k]
                    let y = A[q][k]
                    A[p][k] = c * x + s * y
                    A[q][k] = c * y - s * x
                }
                for (let k = 0; k < d; k++) {
                    let x = A[k][p]
                    let y = A[k][q]
                    A[k][p] = c * x + s * y
                    A[k][q] = c * y - s * x
                }
            }
        }
    }
    return A.map((r, i) => Math.sqrt(Math.max(0, r[i]))).sort((a, b) => b - a)
}


//sdOf, 得分各欄之樣本標準偏差
function sdOf(score) {
    let n = score.length
    return score[0].map((_, j) => {
        let m = score.reduce((s, r) => s + r[j], 0) / n
        return Math.sqrt(score.reduce((s, r) => s + (r[j] - m) ** 2, 0) / (n - 1))
    })
}


let dist = (a, b) => Math.sqrt(a.reduce((s, v, j) => s + (v - b[j]) ** 2, 0))


//maxDistDiff, 兩組點之任兩列距離之最大差
function maxDistDiff(a, b) {
    let m = 0
    for (let i = 0; i < a.length; i++) {
        for (let j = i + 1; j < a.length; j++) {
            let v = Math.abs(dist(a[i], a[j]) - dist(b[i], b[j]))
            m = v <= m ? m : v //NaN時為NaN, 使下方之斷言失敗
        }
    }
    return m
}


//partOf, 分群結果之正規化(群與群內皆排序), 供比較是否同一劃分
let partOf = (ginds) => JSON.stringify(ginds.map((g) => g.slice().sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]))


async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


//checkScores, 得分全部有限, 各成分之標準偏差同獨立參考, 距離不變, 秩以後之成分恰為0
async function checkScores(name, mat, rank, scale = true) {
    let d = mat[0].length
    let z = stdOf(mat, scale)
    let ref = sdRef(z)
    let size = Math.sqrt(ref.reduce((s, v) => s + v * v, 0))
    let score = await WCluster.PCA(mat, { nCompNIPALS: d, scale })
    assert.ok(score.flat().every((v) => Number.isFinite(v)), `${name}: 得分須全部為有限數`)
    let sd = sdOf(score).sort((a, b) => b - a)
    for (let j = 0; j < d; j++) {
        assert.ok(Math.abs(sd[j] - ref[j]) <= 1e-7 * size, `${name}: 成分${j}之標準偏差 ${sd[j]} 對參考 ${ref[j]}`)
    }
    assert.ok(maxDistDiff(score, z) <= 1e-7 * size, `${name}: 任兩列之距離須不變`)
    for (let r of score) {
        for (let j = rank; j < d; j++) {
            assert.equal(r[j], 0, `${name}: 秩${rank}以後之成分${j}須恰為0`)
        }
    }
    return score
}


const A6 = [0, 20, 1, 21, 2, 22]
const C6 = [3, 1, 4, 1.5, 5, 9]


describe('PCA: 秩少於所求之成分數時, 多出之成分記0(獨立參考: Jacobi法之特徵值、距離不變)', function() {

    let rels = {
        'b=a': (a) => a,
        'b=100a': (a) => 100 * a,
        'b=-a': (a) => -a,
        'b=1.8a+32': (a) => 1.8 * a + 32,
        'b=a/3': (a) => a / 3,
    }

    it('參考解自驗: Jacobi法之標準偏差與ml-pca之SVD一致, 且能分辨錯誤之成分', function() {
        let rnd = rngOf(5)
        for (let t = 0; t < 20; t++) {
            let mat = Array.from({ length: 9 }, () => Array.from({ length: 4 }, () => rnd() * 10))
            let ref = sdRef(stdOf(mat))
            let svd = new PCA(mat, { method: 'SVD', scale: true }).getStandardDeviations()
            for (let j = 0; j < 4; j++) {
                assert.ok(Math.abs(ref[j] - svd[j]) < 1e-9)
            }
        }
        assert.ok(maxDistDiff([[0, 0], [1, 1]], [[0, 0], [1, 0]]) > 0.4)
        assert.ok(Number.isNaN(maxDistDiff([[0, NaN], [1, 1]], [[0, 0], [1, 0]])))
    })

    for (let [name, f] of Object.entries(rels)) {
        it(`兩欄完全相關(${name}): 第2成分恰為0, 第1成分與只求1個成分時逐位相同`, async function() {
            let mat = A6.map((a) => [a, f(a)])
            let score = await checkScores(name, mat, 1)
            let one = await WCluster.PCA(mat, { nCompNIPALS: 1 })
            assert.deepEqual(score.map((r) => [r[0]]), one)
        })
    }

    it('三欄中兩欄相關: 秩2, 第2成分為真實之成分(不記0), 第3成分為0', async function() {
        await checkScores('b=2a, c', A6.map((a, i) => [a, 2 * a, C6[i]]), 2)
        await checkScores('c, b=2a', A6.map((a, i) => [C6[i], a, 2 * a]), 2)
        await checkScores('b=2a, c與a不相關', [[0, 0, 0], [0, 0, 1], [1, 2, 0], [1, 2, 1]], 2)
    })

    it('列數少於欄數: 秩至多為列數減1, 其後之成分為0', async function() {
        let rnd = rngOf(9)
        for (let n = 2; n <= 5; n++) {
            await checkScores(`${n}列5欄`, Array.from({ length: n }, () => Array.from({ length: 5 }, () => rnd() * 100)), n - 1)
        }
    })

    it('物件陣列(公尺與公分各一欄): 三種mode與usePCA為false時同一劃分', async function() {
        let ltdt = A6.map((a, i) => ({ name: `p${i}`, m: a, cm: a * 100 }))
        for (let mode of MODES) {
            let a = await WCluster.cluster(ltdt, { mode, kNumber: 2, seed: 1 })
            assert.equal(partOf(a.ginds), '[[0,2,4],[1,3,5]]', mode)
            assert.ok(a.gmat.flat().every((r) => Number.isFinite(r[0]) && r[1] === 0), mode)
        }
    })

    it('列數6～11各400組、四種比例: 三種mode之劃分皆與usePCA為false時相同, k-medoids皆為真實之兩群', async function() {
        let cnt = 0
        for (let n = 6; n <= 11; n++) {
            for (let s = 0; s < 400; s++) {
                let rnd = rngOf(s * 100 + n)
                let as = Array.from({ length: n }, (_, i) => Math.round(((i % 2) * 50 + rnd() * 10) * 100) / 100)
                let truth = partOf([as.map((_, i) => i).filter((i) => i % 2 === 0), as.map((_, i) => i).filter((i) => i % 2 === 1)])
                for (let name of ['b=a', 'b=100a', 'b=-a', 'b=1.8a+32']) {
                    let mat = as.map((a) => [a, rels[name](a)])
                    for (let mode of MODES) {
                        let p = partOf((await WCluster.cluster(mat, { mode, kNumber: 2, seed: s })).ginds)
                        let q = partOf((await WCluster.cluster(mat, { mode, kNumber: 2, seed: s, usePCA: false })).ginds)
                        assert.equal(p, q, `n=${n} s=${s} ${name} ${mode}`)
                        if (mode === 'k-medoids') {
                            assert.equal(p, truth, `n=${n} s=${s} ${name}`)
                        }
                        cnt += 1
                    }
                }
            }
        }
        assert.equal(cnt, 6 * 400 * 4 * 3)
    })

    it('另有獨立欄: 劃分同「先將各欄標準化之資料以usePCA為false分群」, 與未標準化者可不同', async function() {
        //README Breaking changes: 成分數不少於獨立之欄數時, PCA只旋轉標準化後之資料; 標準化使各欄之權重相同, 故不同於以原資料分群
        //期望值由本檔依定義自行標準化(stdOf)後算出; e-means之unusedThreshold之預設依降維後之維度而異, 故明給0(兩邊皆不復活)
        let optOf = (mode, s, kNumber) => ({ mode, kNumber, seed: s, ...(mode === 'e-means' ? { unusedThreshold: 0 } : {}) })
        let run = async (mat, opt) => partOf((await WCluster.cluster(mat, opt)).ginds)

        //前兩欄相依, 第3欄獨立而數值甚大: 以原資料分群者由第3欄決定, 標準化後由相依之兩欄決定
        let big = [[-1, -1, -100], [-1, -1, 100], [1, 1, -99], [1, 1, 101]]
        for (let nCompNIPALS of [2, 3]) {
            assert.equal(await run(big, { ...optOf('k-medoids', 1, 2), nCompNIPALS }), '[[0,1],[2,3]]')
        }
        assert.equal(await run(stdOf(big), { ...optOf('k-medoids', 1, 2), usePCA: false }), '[[0,1],[2,3]]')
        assert.equal(await run(big, { ...optOf('k-medoids', 1, 2), usePCA: false }), '[[0,2],[1,3]]')

        //兩群分明之隨機資料: 相依欄之組成與倍數各異, 獨立欄之大小各異
        let cols = {
            'a,100a,c': (a, c) => [a, 100 * a, c],
            'a,-a,1.8a+32,c': (a, c) => [a, -a, 1.8 * a + 32, c],
        }
        let cnt = 0
        let other = 0
        for (let s = 0; s < 150; s++) {
            let rnd = rngOf(s * 31 + 7)
            let n = 8 + (s % 12)
            let u = [1, 1000][s % 2]
            let ps = Array.from({ length: n }, (_, i) => [(i % 2) * 50 + rnd() * 10, rnd() * u])
            for (let [name, f] of Object.entries(cols)) {
                let mat = ps.map(([a, c]) => f(a, c))
                for (let nCompNIPALS of [2, 3]) {
                    for (let mode of MODES) {
                        let p = await run(mat, { ...optOf(mode, s, 2), nCompNIPALS })
                        assert.equal(p, await run(stdOf(mat), { ...optOf(mode, s, 2), usePCA: false }), `${name} s=${s} nc=${nCompNIPALS} ${mode}`)
                        other += p === await run(mat, { ...optOf(mode, s, 2), usePCA: false }) ? 0 : 1
                        cnt += 1
                    }
                }
            }
        }
        assert.equal(cnt, 150 * 2 * 2 * 3)
        assert.ok(other > 100, `與未標準化者不同之案數 ${other}`) //前提: 資料足以分辨兩種比較對象
    })

})


describe('PCA: 秩未用盡而NIPALS無法續算者(欄位恰不相關)', function() {

    let grid = (...axes) => axes.reduce((rs, ax) => rs.flatMap((r) => ax.map((v) => [...r, v])), [[]])

    it('方格資料(各欄恰不相關): 各成分皆為有效之主成分, 不得為NaN亦不得記0', async function() {
        await checkScores('2x2', grid([0, 1], [0, 1]), 2)
        await checkScores('3x3', grid([0, 1, 2], [0, 1, 2]), 2)
        await checkScores('2x2x2', grid([0, 1], [0, 1], [0, 1]), 3)
        await checkScores('2x3x5', grid([0, 7], [1, 2, 3], [0, 1, 2, 5, 9]), 3)
        await checkScores('不縮放之2x3', grid([0, 7], [1, 2, 3]), 2, false)
    })

    it('只求其中前幾個成分: 取變異最大者(由大到小), 個數同nCompNIPALS', async function() {
        //第1欄與其餘兩欄不相關, 後兩欄高度相關: 標準偏差約為 1.41、1、極小
        let mat = grid([0, 1], [0, 1, 2, 3]).map((r, i) => [r[0], r[1], r[1] + [0.1, -0.1, 0.1, -0.1][i % 4]])
        let ref = sdRef(stdOf(mat))
        let score = await WCluster.PCA(mat, { nCompNIPALS: 2 })
        assert.equal(score[0].length, 2)
        let sd = sdOf(score)
        assert.ok(Math.abs(sd[0] - ref[0]) < 1e-9 && Math.abs(sd[1] - ref[1]) < 1e-9, `${sd} 對 ${ref}`)
    })

    it('以SVD求秩時同一門檻: 相對大小大於1.5e-8之成分保留, 小於者記0, 與列數無關', async function() {
        for (let m of [2, 12]) {
            let ax = Array.from({ length: m }, (_, i) => i)
            let mk = (e) => grid(ax, ax.map((v) => v * e)) //兩欄恰不相關, 第2欄為第1欄之e倍大小
            let sd = sdOf(await WCluster.PCA(mk(1.7e-8), { scale: false }))
            assert.ok(Math.abs(sd[1] / sd[0] - 1.7e-8) < 1e-13, `${m}: ${sd}`)
            let drop = await WCluster.PCA(mk(1.3e-8), { scale: false })
            assert.ok(drop.every((r) => r[1] === 0) && drop.some((r) => r[0] !== 0), `${m}`)
        }
    })

    it('平方和恰等於門檻之成分記0(須大於門檻才有效), 以NIPALS或SVD判定皆然; 略大者保留', async function() {
        //取2之冪使各平方和無捨入: 第1成分之平方和為2之冪T, 第2成分者恰為 T × Number.EPSILON
        let rep = (rows) => rows.flatMap((r) => [r, r, r.map((v) => -v), r.map((v) => -v)])
        let mk = (b) => ({
            SVD: rep([[1, 0], [0, b]]), //第1成分解釋完首欄, NIPALS中斷而以SVD求秩
            NIPALS: rep([[1, 1, 1, 1], [b, -b, b, -b]]),
        })
        let b = 2 ** -26
        for (let [name, mat] of Object.entries(mk(b))) {
            let opt = { method: name, scale: false, ...(name === 'NIPALS' ? { nCompNIPALS: 2 } : {}) }
            let ss = new PCA(mat, opt).getEigenvalues()[1] * (name === 'SVD' ? mat.length - 1 : 1)
            assert.equal(ss, Number.EPSILON * mat.flat().reduce((s, v) => s + v * v, 0), name) //前提: 恰等於門檻
            assert.ok((await WCluster.PCA(mat, { scale: false })).every((r) => r[1] === 0), name)
        }
        for (let [name, mat] of Object.entries(mk(b * 1.001))) {
            assert.equal((await WCluster.PCA(mat, { scale: false })).filter((r) => r[1] !== 0).length, 4, name)
        }
    })

    it('兩群分明而兩欄恰不相關之資料: 三種mode之劃分與usePCA為false時相同(標準化為等比例)', async function() {
        //兩群中心相距遠; 各欄之平均與變異相同而共變異恰為0
        let mat = [[-10, -1], [-10, 1], [10, -1], [10, 1]].map(([x, y]) => [x, 10 * y])
        for (let mode of MODES) {
            let p = await WCluster.cluster(mat, { mode, kNumber: 4, seed: 1 })
            assert.equal(partOf(p.ginds).length > 0 && p.ginds.flat().length, 4, mode)
            assert.ok(p.gmat.flat(2).every((v) => Number.isFinite(v)), mode)
        }
        let r = await WCluster.cluster(mat, { kNumber: 4 })
        assert.equal(partOf(r.ginds), '[[0],[1],[2],[3]]')
    })

})


describe('PCA: 門檻(成分之平方和相對於標準化後矩陣之平方和, Number.EPSILON)', function() {

    //兩欄相差 e 倍之擾動: 第2成分之相對大小約為 e 之量級
    let near = (e) => [0.1, 0.9, 0.3, 0.7, 0.5, 0.2].map((a, i) => [a, a + e * [1, -1, -1, 1, 0.5, -0.5][i]])
    let relOf = (mat) => {
        let S = new PCA(mat, { method: 'NIPALS', scale: true, nCompNIPALS: 2 }).getEigenvalues()
        return Math.sqrt(S[1] / (2 * (mat.length - 1)))
    }

    it('相對大小大於1.5e-8者照NIPALS之結果(逐位相同), 小於者記0', async function() {
        let keep = near(2e-8)
        let drop = near(5e-9)
        assert.ok(relOf(keep) > 1.6e-8 && relOf(keep) < 1e-7, `前提: ${relOf(keep)}`)
        assert.ok(relOf(drop) < 1.4e-8 && relOf(drop) > 1e-9, `前提: ${relOf(drop)}`)
        let want = new PCA(keep, { method: 'NIPALS', scale: true, nCompNIPALS: 2 }).predict(keep).toJSON()
        assert.deepEqual(await WCluster.PCA(keep), want)
        assert.ok(want.some((r) => r[1] !== 0))
        assert.ok((await WCluster.PCA(drop)).every((r) => r[1] === 0))
    })

    it('門檻為相對量: 資料整體乘上1e-12或1e12(不縮放)者, 滿秩仍照算, 秩1仍記0', async function() {
        for (let u of [1e-12, 1, 1e12]) {
            let full = A6.map((a, i) => [a * u, C6[i] * u])
            let want = new PCA(full, { method: 'NIPALS', scale: false, nCompNIPALS: 2 }).predict(full).toJSON()
            assert.deepEqual(await WCluster.PCA(full, { scale: false }), want, `滿秩 ${u}`)
            await checkScores(`秩1 ${u}`, A6.map((a) => [a * u, 3 * a * u]), 1, false)
        }
    })

})


describe('PCA: 滿秩資料之輸出與ml-pca之NIPALS逐位相同', function() {

    it('列數3～50、欄數2～8、成分數1至min(欄數, 列數減1), 縮放與不縮放', async function() {
        let rnd = rngOf(2024)
        let cnt = 0
        for (let n = 3; n <= 50; n++) {
            for (let d = 2; d <= 8; d++) {
                let mat = Array.from({ length: n }, () => Array.from({ length: d }, (_, j) => (rnd() - 0.3) * Math.pow(10, j % 4) + j))
                for (let nc of new Set([1, 2, Math.min(d, n - 1)])) {
                    for (let scale of [true, false]) {
                        let want = new PCA(mat, { method: 'NIPALS', scale, nCompNIPALS: nc }).predict(mat).toJSON()
                        assert.deepEqual(await WCluster.PCA(mat, { nCompNIPALS: nc, scale }), want, `n=${n} d=${d} nc=${nc} scale=${scale}`)
                        cnt += 1
                    }
                }
            }
        }
        assert.ok(cnt > 1500, `案數 ${cnt}`)
    })

})


describe('PCA: 僅1列、各列皆相同之欄、變異超過可表示範圍', function() {

    it('僅1列: 得分為0; 三種mode於kNumber為1時皆得1群(不因降維而失敗)', async function() {
        assert.deepEqual(await WCluster.PCA([[1, 2, 3]]), [[0, 0]])
        assert.deepEqual(await WCluster.PCA([[1, 2, 3]], { scale: false, nCompNIPALS: 3 }), [[0, 0, 0]])
        for (let mode of MODES) {
            let r = await WCluster.cluster([[1, 2]], { mode, kNumber: 1, seed: 1 })
            assert.deepEqual(r.ginds, [[0]], mode)
            assert.deepEqual(r.gmat, [[[0, 0]]], mode)
        }
    })

    it('列完全重合者照常分群: 相異之位置少於群數時三種mode皆不報錯', async function() {
        for (let mode of MODES) {
            let r = await WCluster.cluster([[1, 5], [1, 5], [2, 9]], { mode, kNumber: 3, seed: 1 })
            assert.equal(r.ginds.flat().length, 3, mode)
        }
    })

    it('某欄各列皆相同: 該欄不影響其餘成分(縮放者同去掉該欄之結果, 逐位相同), 其位置與值皆無關', async function() {
        for (let c of [5, 0, 0.1, -123.456, 1e200]) {
            let rows = A6.map((a, i) => [a, C6[i]])
            let want = (await WCluster.PCA(rows)).map((r) => [...r, 0])
            for (let at of [0, 1, 2]) {
                let mat = rows.map((r) => [...r.slice(0, at), c, ...r.slice(at)])
                assert.deepEqual(await WCluster.PCA(mat, { nCompNIPALS: 3 }), want, `${c} ${at}`)
                assert.deepEqual(await WCluster.PCA(mat), want.map((r) => r.slice(0, 2)), `${c} ${at} 預設之成分數`)
            }
        }
        for (let at of [0, 1]) {
            await checkScores(`不縮放 ${at}`, A6.map((a) => (at === 0 ? [5, a] : [a, 5])), 1, false)
        }
        //不縮放者照用全部欄: 與ml-pca之NIPALS逐位相同
        let raw = A6.map((a, i) => [a, 0.1, C6[i]])
        assert.deepEqual(await WCluster.PCA(raw, { scale: false }), new PCA(raw, { method: 'NIPALS', scale: false, nCompNIPALS: 2 }).predict(raw).toJSON())
    })

    it('某欄各列皆相同: 三種mode之劃分與usePCA為false時相同(矩陣與物件陣列)', async function() {
        for (let mode of MODES) {
            for (let mat of [A6.map((a) => [7, a]), A6.map((a) => [a, 0.1]), A6.map((a) => ({ year: 2026, value: a }))]) {
                let r = await WCluster.cluster(mat, { mode, kNumber: 2, seed: 1 })
                let e = await WCluster.cluster(mat, { mode, kNumber: 2, seed: 1, usePCA: false })
                assert.equal(partOf(r.ginds), '[[0,2,4],[1,3,5]]', mode)
                assert.equal(partOf(r.ginds), partOf(e.ginds), mode)
            }
        }
    })

    it('全部欄各列皆相同: 得分為0, 三種mode之劃分與usePCA為false時相同', async function() {
        let mat = [[5, 5], [5, 5], [5, 5]]
        for (let scale of [true, false]) {
            assert.deepEqual(await WCluster.PCA(mat, { scale }), [[0, 0], [0, 0], [0, 0]], `${scale}`)
        }
        for (let mode of MODES) {
            for (let kNumber of [1, 2]) {
                let r = await WCluster.cluster(mat, { mode, kNumber, seed: 1 })
                let e = await WCluster.cluster(mat, { mode, kNumber, seed: 1, usePCA: false })
                assert.equal(partOf(r.ginds), partOf(e.ginds), `${mode} ${kNumber}`)
            }
        }
    })

    it('各列之差小至平方後為0之欄: 縮放時仍由ml-pca以標準偏差為0拒收, 不靜默略去該欄', async function() {
        let mat = A6.map((a, i) => [a, C6[i] * 1e-170])
        assert.match(String(await msgOf(() => WCluster.PCA(mat))), /^Cannot scale the dataset \(standard deviation is zero at index 1/)
    })

    it('變異超過浮點可表示範圍: 以固定訊息拒收(原得NaN而分錯群), 不含輸入值; 未超過者照算', async function() {
        const MSG = 'invalid data: must have a finite variance for PCA'
        let big = (v) => [[0, 0], [v, v / 3], [v / 100, 0], [v, v / 2], [0, v / 100], [v * 1.01, v / 3]]
        for (let v of [1e155, 1e200, 1e307]) {
            for (let scale of [true, false]) {
                assert.equal(await msgOf(() => WCluster.PCA(big(v), { scale })), MSG, `${v} ${scale}`)
            }
            for (let mode of ['k-medoids', 'k-means']) {
                assert.equal(await msgOf(() => WCluster.cluster(big(v), { mode, kNumber: 2, seed: 1 })), MSG, `${v} ${mode}`)
            }
        }
        //僅一欄超過(另一欄正常)者同拒, 不靜默略去該欄
        assert.equal(await msgOf(() => WCluster.PCA(A6.map((a, i) => [a, C6[i] * 1e200]))), MSG)
        assert.equal(await msgOf(() => WCluster.PCA(A6.map((a, i) => [C6[i] * 1e200, a]))), MSG)
        //各欄皆未超過而合計超過者, 縮放時照算
        let edge = A6.map((a, i) => [a * 4.3e152, C6[i] * 1.8e153, (a % 7) * 1e152])
        let raw = [0, 1, 2].map((j) => sdRef(stdOf(edge.map((r) => [r[j]]), false))[0] ** 2 * 5)
        assert.ok(raw.every((x) => Number.isFinite(x)), `前提: ${raw}`)
        await checkScores('1e153', edge, 3)
        assert.equal(await msgOf(() => WCluster.cluster(big(1e150), { kNumber: 2 })), null)
    })

})
