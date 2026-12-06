/* eslint-disable no-new-wrappers */
import assert from 'assert'
import WCluster from '../src/WCluster.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//規格來源: 跨套件規格〈輸入參數之檢測機制〉K3(一般執行參數: 給了而無效視為未給、取預設,不報錯)、K4(檢測之值即使用之值: 數字字串轉為數字)、K9(訊息與警告不回顯輸入值);
//套件規則帳本 sgud/rule/rulebook.md 之 R-EM-03(nCompNIPALS 之讀取,第951項④續修訂)與 R-OPT-01:
//  - nCompNIPALS(PCA 降維後之維度)須為正整數(數字或數字字串,以 wsemi getOptReader 之 rd.int 讀取, 轉換後使用), 預設2;
//  - 0、負數、非整數(1.5、2.9)、非數字字串、Infinity、NaN、布林、BigInt、包裝物件、陣列、物件等一律視為未給、取預設2(不再交給 ml-pca 拋其原生訊息、亦不再取整);
//  - 有效值超過資料之維度時仍拒收(沿用既有: 上限取決於資料, 非 opt 本身之性質);
//  - WCluster.PCA 與 WCluster.cluster(usePCA 為 true) 兩個入口之行為一致.
//各格之值逐筆相異(依列號與欄號), 筆數(8)與維度(4)不相等

const MAT = Array.from({ length: 8 }, (_, i) => [
    (i % 2) * 9 + i * 0.37 + 0.11,
    (i % 3) * 4 - i * 0.19 + 0.23,
    i * 0.53 + (i % 4) * 1.7 + 0.31,
    5 - i * 0.41 + (i % 5) * 0.9,
])
const D = 4

//label, 不內插值本身之案名(已撤銷之 Proxy 等亦安全); 此處之值皆為一般值, 仍以 try 保護
function label(v) {
    try {
        if (typeof v === 'bigint') {
            return `${v}n`
        }
        if (typeof v === 'symbol') {
            return 'symbol'
        }
        if (Object.is(v, -0)) {
            return '-0'
        }
        if (typeof v === 'function') {
            return 'function'
        }
        if (v instanceof Number) {
            return 'new Number'
        }
        return `${typeof v}:${JSON.stringify(v)}`
    }
    catch (err) {
        return 'unprintable'
    }
}

//width, 結果之維度數
const widthPCA = (r) => r[0].length
const widthCluster = (r) => r.gmat[0][0].length

async function pca(v) {
    return WCluster.PCA(MAT, { nCompNIPALS: v })
}
async function clu(v, mode = 'k-means') {
    return WCluster.cluster(MAT, { mode, kNumber: 2, seed: 1, nCompNIPALS: v })
}
async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


describe('nCompNIPALS 之讀取(R-EM-03 修訂, K3、K4)', function() {

    this.timeout(60000)

    it('合成資料有鑑別力: 8列x4欄逐格相異, 各維度數之結果互不相同(1~4維), 預設為2維', async function() {
        let flat = MAT.flat()
        assert.ok(new Set(flat).size === flat.length, '各格之值須逐筆相異')
        let seen = new Set()
        for (let k = 1; k <= D; k++) {
            let r = await pca(k)
            assert.strictEqual(widthPCA(r), k)
            seen.add(JSON.stringify(r))
        }
        assert.strictEqual(seen.size, D)
        assert.strictEqual(widthPCA(await WCluster.PCA(MAT)), 2)
        assert.strictEqual(widthPCA(await WCluster.PCA(MAT, {})), 2)
    })

    it('有效之正整數(數字或數字字串, 轉換後使用): PCA 與 cluster 之維度為該值, 數字字串之結果與數值逐位相同(K4)', async function() {
        let forms = [[1, [1, '1', ' 1 ', '+1', '1.0', '1e0']], [2, [2, '2', ' 2 ', '2.0']], [3, [3, '3', ' 3 ', '+3', '3e0', 3.0]], [4, [4, '4', '04', '4.']]]
        for (let [k, vs] of forms) {
            let refP = await pca(k)
            let refC = await clu(k)
            assert.strictEqual(widthPCA(refP), k)
            assert.strictEqual(widthCluster(refC), k)
            for (let v of vs) {
                assert.deepStrictEqual(await pca(v), refP, `PCA ${label(v)}`)
                assert.deepStrictEqual(await clu(v), refC, `cluster ${label(v)}`)
            }
        }
    })

    it('K3: 0、負數、非整數、非數字字串、Infinity、NaN、布林、null、BigInt、包裝物件、陣列、物件一律視為未給, 取預設2(PCA 與 cluster 之三 mode, 結果同不給該鍵), 不報錯', async function() {
        //每個值於本資料下, 若被當成有效數字使用(取整、取絕對值、ml-pca 原生處理)皆不會得到預設2維之結果
        let bad = [0, -0, -1, -2, 1.5, 2.9, 0.5, 3.1, '0', '-1', '1.5', '2.5', 'x', '', ' ', 'Infinity', '-Infinity', Infinity, -Infinity, NaN, true, false, null, undefined, 1n, 2n, new Number(3), [3], { valueOf: () => 3 }, {}, [], () => 3]
        let defP = await WCluster.PCA(MAT, {})
        assert.strictEqual(widthPCA(defP), 2)
        for (let v of bad) {
            assert.deepStrictEqual(await pca(v), defP, `PCA ${label(v)}`)
        }
        for (let mode of ['k-medoids', 'k-means', 'e-means']) {
            let defC = await WCluster.cluster(MAT, { mode, kNumber: 2, seed: 1 })
            assert.strictEqual(widthCluster(defC), 2)
            for (let v of bad) {
                assert.deepStrictEqual(await clu(v, mode), defC, `cluster ${mode} ${label(v)}`)
            }
        }
    })

    it('十六進位字串與 isnum 收而 isenum 不收之寫法視為未給(K4: 不再經 isnum 之寬鬆判定): \'0x3\'、\'0b11\'、\'0o3\' 取預設2而非3', async function() {
        let defP = await WCluster.PCA(MAT, {})
        for (let v of ['0x3', '0b11', '0o3']) {
            assert.deepStrictEqual(await pca(v), defP, `PCA ${label(v)}`)
            assert.strictEqual(widthCluster(await clu(v)), 2, `cluster ${label(v)}`)
        }
    })

    it('超過資料之維度之有效整數仍拒收(上限取決於資料, 沿用既有): 訊息為 nCompNIPALS[N] is more than the dimension[D] of data', async function() {
        for (let v of [5, '5', 9]) {
            assert.strictEqual(await msgOf(() => pca(v)), `nCompNIPALS[${Number(v)}] is more than the dimension[${D}] of data`, `PCA ${label(v)}`)
            assert.strictEqual(await msgOf(() => clu(v)), `nCompNIPALS[${Number(v)}] is more than the dimension[${D}] of data`, `cluster ${label(v)}`)
        }
        //上限本身(= 維度)為有效
        assert.strictEqual(widthPCA(await pca(D)), D)
    })

    it('opt.debug 為 true 時: 無效值警告為固定詞彙(含 must be a positive integer, using default 2), 不含輸入值; 有效值不警告', async function() {
        let logs = []
        let funLog = (msg) => {
            logs.push(msg)
        }
        for (let v of [0, -1, 1.5, 'SECRET', '0x3']) {
            getOptReader.resetWarned()
            logs = []
            await WCluster.PCA(MAT, { nCompNIPALS: v, debug: true, funLog })
            assert.deepStrictEqual(logs, ['[w-cluster PCA] invalid opt.nCompNIPALS: must be a positive integer, using default 2'], `PCA ${label(v)}`)
            getOptReader.resetWarned()
            logs = []
            await WCluster.cluster(MAT, { kNumber: 2, nCompNIPALS: v, debug: true, funLog })
            assert.deepStrictEqual(logs, ['[w-cluster cluster] invalid opt.nCompNIPALS: must be a positive integer, using default 2'], `cluster ${label(v)}`)
        }
        for (let v of [1, 2, '3', ' 4 ']) {
            getOptReader.resetWarned()
            logs = []
            await WCluster.PCA(MAT, { nCompNIPALS: v, debug: true, funLog })
            await WCluster.cluster(MAT, { kNumber: 2, nCompNIPALS: v, debug: true, funLog })
            assert.strictEqual(logs.length, 0, `有效值 ${label(v)} 不應警告`)
        }
    })

    it('存取器拋錯之 nCompNIPALS 視為未給(K3), 且每鍵只讀一次', async function() {
        let reads = 0
        let o = { kNumber: 2, seed: 1 }
        Object.defineProperty(o, 'nCompNIPALS', {
            enumerable: true,
            get() {
                reads++
                throw new Error('boom')
            },
        })
        assert.deepStrictEqual(await WCluster.cluster(MAT, o), await WCluster.cluster(MAT, { kNumber: 2, seed: 1 }))
        assert.strictEqual(reads, 1)
    })

})
