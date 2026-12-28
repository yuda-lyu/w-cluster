/* eslint-disable no-new-wrappers */
import assert from 'assert'
import vm from 'vm'
import WCluster from '../src/WCluster.mjs'
import { parseOpt } from '../src/WEmeans.mjs'
import { pamMedoids } from '../src/pamMedoids.mjs'
import { claraMedoids } from '../src/claraMedoids.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//規格來源: 跨套件規格〈輸入參數之檢測機制〉§4 V4(丙)、V11、K3與其例外(§11):
//  - opt本身須為一般物件(原型為Object.prototype或null), 只讀其自有屬性且每鍵只讀一次; undefined、null視為未給;
//  - 無K3例外之嚴格鍵之入口(WCluster.PCA): opt為非一般物件(陣列、函數、Date、類別實例、已撤銷之Proxy等)時整份視為未給, 各鍵取預設;
//  - 有嚴格鍵之入口(WCluster.cluster之kNumber決定分群數、seed決定可重現性、mode決定算法、usePCA決定資料口徑、funDist決定距離, 皆為K3例外: 給了而無效即拒; mode、usePCA、funDist自2026-12-15 cl1208起): 非一般物件之opt拒收'invalid opt: must be a readable object';
//  - 一般之鍵讀取拋錯(存取器拋錯)視為未給, 嚴格鍵讀取拋錯則拒; 訊息依V19, 不回顯輸入值(V20); opt.debug為true時非預期之輸入另經opt.funLog警告(K3).
//斷言不內插opt本身(已撤銷之Proxy於組訊息時會拋錯), 一律以固定訊息之assert.ok或比對回傳之一般資料.

//各列各欄之值逐筆相異
let mat = [
    [1.1, 2.3, 3.7],
    [2.2, 3.1, 1.4],
    [9.3, 8.2, 7.6],
    [8.4, 9.9, 9.1],
    [5.5, 5.2, 5.8],
    [1.6, 1.9, 2.4],
]

//rows, 40列x3欄, 4個群, 各欄之值加上隨列號而變之小量(逐筆相異)
let rows = []
for (let i = 0; i < 40; i++) {
    rows.push([(i % 4) * 5 + (i % 7) * 0.31 + i * 0.013, (i % 4) * -3 + (i % 5) * 0.17 + i * 0.026, (i % 3) * 0.9 + (i % 11) * 0.07 + (i % 4) + i * 0.039])
}

const MSG_OPT = 'invalid opt: must be a readable object'
const MSG_K = 'invalid opt.kNumber: must be an integer from 1 to the number of data rows'
const MSG_SEED = 'invalid opt.seed: must be a safe integer'


//revoked, 回傳已撤銷之Proxy(目標為物件或函數)
function revoked(target) {
    let p = Proxy.revocable(target, {})
    p.revoke()
    return p.proxy
}


//msgOf, 呼叫並回傳拋出或reject之訊息(未拋錯回null; 不保留錯誤物件)
async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


//nonPlainOpts, 非一般物件之opt(各附看似有效之鍵, 若被讀取即改變結果)
function nonPlainOpts(keyed) {
    class Opt {
        constructor() {
            Object.assign(this, keyed)
        }
    }
    return [
        ['已撤銷之物件Proxy', () => revoked({ ...keyed })],
        ['已撤銷之函數Proxy', () => revoked(function() {})],
        ['getPrototypeOf陷阱拋錯之Proxy', () => new Proxy({ ...keyed }, {
            getPrototypeOf() {
                throw new Error('trap')
            }
        })],
        ['類別實例', () => new Opt()],
        ['Date', () => Object.assign(new Date(0), keyed)],
        ['陣列', () => Object.assign([], keyed)],
        ['函數', () => Object.assign(function() {}, keyed)],
        ['繼承自他物件', () => Object.assign(Object.create({ ...keyed }), {})],
        ['字串', () => 'abc'],
        ['數字', () => 5],
        ['布林', () => true],
    ]
}


describe('V4丙: 公開入口對opt本身之處置', function() {

    it('cluster有嚴格鍵(kNumber、seed): opt為非一般物件(含已撤銷之物件與函數Proxy)時拒收, 固定訊息; 數據檢測先於opt', async function() {
        let keyed = { mode: 'k-means', kNumber: 3, seed: 1 }
        let base = await WCluster.cluster(mat, {})
        assert.notDeepStrictEqual(await WCluster.cluster(mat, keyed), base, '前提: 所帶之鍵若被讀取即改變結果')
        for (let [name, mk] of nonPlainOpts(keyed)) {
            assert.strictEqual(await msgOf(() => WCluster.cluster(mat, mk())), MSG_OPT, name)
        }
        //數據無效時先報數據之錯(既有訊息不變)
        assert.strictEqual(await msgOf(() => WCluster.cluster(123, revoked({}))), 'data is not eff. array')
    })

    it('cluster: opt為undefined、null視為未給(同空物件); 一般物件(本realm、他realm、null原型、包裝一般物件之Proxy)照常讀取', async function() {
        let keyed = { mode: 'k-means', kNumber: 3, seed: 1 }
        let base = await WCluster.cluster(mat, {})
        assert.deepStrictEqual(await WCluster.cluster(mat), base)
        assert.deepStrictEqual(await WCluster.cluster(mat, undefined), base)
        assert.deepStrictEqual(await WCluster.cluster(mat, null), base)
        let want = await WCluster.cluster(mat, keyed)
        assert.notDeepStrictEqual(want, base, '前提: 所給之鍵改變結果')
        let foreign = vm.runInNewContext('({ mode: "k-means", kNumber: 3, seed: 1 })')
        assert.ok(Object.getPrototypeOf(foreign) !== Object.prototype, '前提: 他realm物件之原型不是本realm之Object.prototype')
        for (let o of [{ ...keyed }, Object.assign(Object.create(null), keyed), new Proxy({ ...keyed }, {}), foreign]) {
            assert.deepStrictEqual(await WCluster.cluster(mat, o), want)
        }
    })

    it('PCA無嚴格鍵: opt為非一般物件(含已撤銷之物件與函數Proxy)時整份視為未給(同空物件), 不拒; undefined、null亦同; 一般物件照常讀取', async function() {
        let keyed = { scale: false, nCompNIPALS: 1 }
        let base = await WCluster.PCA(mat, {})
        assert.deepStrictEqual(await WCluster.PCA(mat), base)
        assert.deepStrictEqual(await WCluster.PCA(mat, null), base)
        let want = await WCluster.PCA(mat, keyed)
        assert.notDeepStrictEqual(want, base, '前提: 所給之鍵改變結果')
        for (let [name, mk] of nonPlainOpts(keyed)) {
            let r = null
            let m = null
            try {
                r = await WCluster.PCA(mat, mk())
            }
            catch (err) {
                m = err.message
            }
            assert.strictEqual(m, null, `${name}: PCA不得拒收`)
            assert.deepStrictEqual(r, base, name)
        }
        let foreign = vm.runInNewContext('({ scale: false, nCompNIPALS: 1 })')
        for (let o of [{ ...keyed }, Object.assign(Object.create(null), keyed), new Proxy({ ...keyed }, {}), foreign]) {
            assert.deepStrictEqual(await WCluster.PCA(mat, o), want)
        }
    })

})


describe('K3例外: kNumber(決定分群數)、seed(決定可重現性)給了而無效即拒', function() {

    it('kNumber: 全部mode, 給了而非1至n(數據列數)之整數(含n+1、3.7、十六進位字串、包裝物件、BigInt)即拒, 固定訊息、不回顯值; undefined、null取預設; 邊界1與n有效', async function() {
        //規格§11〈決定資料口徑之opt比照〉: 超範圍若改用預設會靜默改變分群數
        let n = mat.length
        let bads = [0, -1, n + 1, 1000, 'x', true, false, 3.7, '0x3', new Number(3), 3n, NaN, Infinity, '', ' ', [3], { a: 3 }, 'SECRET']
        for (let mode of ['k-medoids', 'k-means', 'e-means']) {
            let o = { mode, usePCA: false, seed: 1 }
            for (let [i, bad] of bads.entries()) {
                assert.strictEqual(await msgOf(() => WCluster.cluster(mat, { ...o, kNumber: bad })), MSG_K, `${mode}: bad[${i}]`)
            }
            //未給(undefined、null、無此鍵)取預設2, 結果相同
            let def = await WCluster.cluster(mat, o)
            for (let v of [undefined, null]) {
                assert.deepStrictEqual(await WCluster.cluster(mat, { ...o, kNumber: v }), def, `${mode}: ${v}`)
            }
            assert.strictEqual(def.ginds.length, 2, `${mode}: 預設2群`)
            //邊界: 1與n有效
            assert.strictEqual((await WCluster.cluster(mat, { ...o, kNumber: 1 })).ginds.length, 1, `${mode}: k=1`)
            let rN = await WCluster.cluster(mat, { ...o, kNumber: n })
            assert.deepStrictEqual(rN.ginds.flat().sort((x, y) => x - y), Array.from({ length: n }, (v, i) => i), `${mode}: k=n`)
        }
    })

    it('kNumber: 數字字串(含前後空白、3.0)轉換後使用(K4), 結果同數值', async function() {
        for (let mode of ['k-medoids', 'k-means', 'e-means']) {
            let o = { mode, usePCA: false, seed: 1 }
            let r3 = await WCluster.cluster(rows, { ...o, kNumber: 3 })
            let r2 = await WCluster.cluster(rows, o)
            assert.notDeepStrictEqual(r3, r2, `${mode}: 前提: kNumber 3不同於預設2`)
            for (let v of ['3', ' 3 ', '3.0']) {
                assert.deepStrictEqual(await WCluster.cluster(rows, { ...o, kNumber: v }), r3, `${mode}: kNumber='${v}'`)
            }
        }
    })

    it('seed: k-means、e-means給了而非安全整數(含1.5、十六進位字串、包裝物件、BigInt、2^53)即拒, 固定訊息、不回顯值; undefined、null視為未給; 數字字串轉換後使用(K4)', async function() {
        //規格§11〈決定可重現性之opt比照〉: 無效值若改為隨機初始化會使使用端誤以為可重現
        let bads = [1.5, 'x', NaN, Infinity, -Infinity, true, false, [1], {}, new Number(1), 10n, '', ' ', '0x3', 2 ** 53, 'SECRET']
        for (let mode of ['k-means', 'e-means']) {
            let o = { mode, kNumber: 3, usePCA: false }
            for (let [i, bad] of bads.entries()) {
                assert.strictEqual(await msgOf(() => WCluster.cluster(rows, { ...o, seed: bad })), MSG_SEED, `${mode}: bad[${i}]`)
            }
            //未給: 不拒且涵蓋全部列(隨機初始化)
            for (let v of [undefined, null]) {
                let r = await WCluster.cluster(rows, { ...o, seed: v })
                assert.deepStrictEqual(r.ginds.flat().sort((x, y) => x - y), Array.from({ length: rows.length }, (x, i) => i), `${mode}: ${v}`)
            }
            //有效: 數字字串(含前後空白、負數)轉換後使用, 結果同數值且可重現
            let r7 = await WCluster.cluster(rows, { ...o, seed: 7 })
            assert.deepStrictEqual(await WCluster.cluster(rows, { ...o, seed: 7 }), r7, `${mode}: 可重現`)
            for (let v of ['7', ' 7 ']) {
                assert.deepStrictEqual(await WCluster.cluster(rows, { ...o, seed: v }), r7, `${mode}: seed='${v}'`)
            }
            assert.deepStrictEqual(await WCluster.cluster(rows, { ...o, seed: '-3' }), await WCluster.cluster(rows, { ...o, seed: -3 }), `${mode}: 負數`)
            assert.ok((await WCluster.cluster(rows, { ...o, seed: 0 })).ginds.length > 0, `${mode}: seed為0有效`)
        }
        //k-means之不同seed結果不同(前提: seed確實被使用)
        let a = await WCluster.cluster(rows, { mode: 'k-means', kNumber: 3, usePCA: false, seed: 7 })
        let b = await WCluster.cluster(rows, { mode: 'k-means', kNumber: 3, usePCA: false, seed: 8 })
        assert.notDeepStrictEqual(a, b, '前提: 不同seed給出不同結果')
    })

    it('seed: k-medoids不使用seed(不讀取), 無效值不拒、結果同未給', async function() {
        let o = { mode: 'k-medoids', kNumber: 3, usePCA: false }
        let base = await WCluster.cluster(rows, o)
        for (let bad of [1.5, 'x', NaN, true, [1], {}, new Number(1), 10n]) {
            assert.deepStrictEqual(await WCluster.cluster(rows, { ...o, seed: bad }), base)
        }
        //不讀取: 拋錯之存取器不被觸發
        let reads = 0
        let t = { ...o }
        Object.defineProperty(t, 'seed', {
            enumerable: true,
            get() {
                reads += 1
                throw new Error('getter')
            }
        })
        assert.deepStrictEqual(await WCluster.cluster(rows, t), base)
        assert.strictEqual(reads, 0)
    })

})


describe('V4/V11: 公開入口之鍵經getOptReader讀取(自有屬性、每鍵一次、讀取拋錯依K3與其例外處置)', function() {

    //各一般之鍵: [鍵, 有效值, 該鍵以外之基準opt]; 有效值皆使結果不同於未給
    let funDist = (a, b) => Math.abs(a[2] - b[2])
    let loose = [
        ['mode', 'k-means', { kNumber: 3, seed: 1, usePCA: false }],
        ['usePCA', false, { mode: 'k-means', kNumber: 3, seed: 1 }],
        ['nCompNIPALS', 1, { mode: 'k-means', kNumber: 3, seed: 1 }],
        ['funDist', funDist, { mode: 'k-medoids', kNumber: 3, usePCA: false }],
        ['useMethod', 'simple', { mode: 'k-medoids', kNumber: 3, usePCA: false }],
    ]

    it('一般之鍵(nCompNIPALS、useMethod)讀取拋錯(存取器拋錯)時視為未給(同不給該鍵), 不拋錯; mode、usePCA、funDist為嚴格鍵(2026-12-15 cl1208), 讀取拋錯即拒', async function() {
        for (let [key, value, rest] of loose) {
            if (['mode', 'usePCA', 'funDist'].includes(key)) {
                let t = { ...rest }
                Object.defineProperty(t, key, {
                    enumerable: true,
                    get() {
                        throw new Error('SECRET')
                    }
                })
                let m = await msgOf(() => WCluster.cluster(rows, t))
                assert.ok(typeof m === 'string' && m.startsWith(`invalid opt.${key}: must be `) && !m.includes('SECRET'), `${key}之存取器拋錯時拒收(固定訊息)`)
                continue
            }
            let def = await WCluster.cluster(rows, rest)
            let want = await WCluster.cluster(rows, { ...rest, [key]: value })
            assert.notDeepStrictEqual(want, def, `前提: ${key}之有效值改變結果`)
            let t = { ...rest }
            Object.defineProperty(t, key, {
                enumerable: true,
                get() {
                    throw new Error('getter')
                }
            })
            let r = null
            let m = null
            try {
                r = await WCluster.cluster(rows, t)
            }
            catch (err) {
                m = err.message
            }
            assert.strictEqual(m, null, `${key}之存取器拋錯時不得拋錯`)
            assert.deepStrictEqual(r, def, key)
        }
    })

    it('嚴格鍵(kNumber、seed)讀取拋錯(存取器拋錯)時拒收, 固定訊息', async function() {
        for (let [key, msg] of [['kNumber', MSG_K], ['seed', MSG_SEED]]) {
            let t = { mode: 'k-means', kNumber: 3, seed: 1, usePCA: false }
            Object.defineProperty(t, key, {
                enumerable: true,
                get() {
                    throw new Error('SECRET')
                }
            })
            assert.strictEqual(await msgOf(() => WCluster.cluster(rows, t)), msg, key)
        }
    })

    it('各鍵只讀一次: mode為k-means(含kNumber、seed)與e-means(含e-means專屬鍵)皆然; kNumber於e-means不再讀兩次', async function() {
        let sets = [
            { mode: 'k-means', kNumber: 3, seed: 1, usePCA: false, nCompNIPALS: 1, funDist, useMethod: 'simple' },
            { mode: 'e-means', kNumber: 3, seed: 1, usePCA: false, nCompNIPALS: 1, funDist, useMethod: 'simple', nEpochs: 2, batchSize: 5, alpha0: 0.3, batchLaw: 'quality', unusedThreshold: 0.2, init: 'k-means++' },
        ]
        for (let valid of sets) {
            let want = await WCluster.cluster(rows, valid)
            let cnt = {}
            let o = {}
            for (let key of Object.keys(valid)) {
                cnt[key] = 0
                Object.defineProperty(o, key, {
                    enumerable: true,
                    get() {
                        cnt[key] += 1
                        return valid[key]
                    }
                })
            }
            assert.deepStrictEqual(await WCluster.cluster(rows, o), want, valid.mode)
            for (let key of Object.keys(valid)) {
                assert.strictEqual(cnt[key], 1, `${valid.mode}: ${key}之讀取次數`)
            }
        }
        //PCA之鍵亦只讀一次
        let cntP = { scale: 0, nCompNIPALS: 0 }
        let p = {}
        for (let [key, v] of [['scale', false], ['nCompNIPALS', 1]]) {
            Object.defineProperty(p, key, {
                enumerable: true,
                get() {
                    cntP[key] += 1
                    return v
                }
            })
        }
        assert.deepStrictEqual(await WCluster.PCA(mat, p), await WCluster.PCA(mat, { scale: false, nCompNIPALS: 1 }))
        assert.deepStrictEqual(cntP, { scale: 1, nCompNIPALS: 1 })
    })

    it('只讀自有屬性: 僅繼承自Object.prototype之鍵(含kNumber、seed、PCA之scale)不讀', async function() {
        //讀opt發生於cluster/PCA呼叫之同步區段(首個await之前), 故暫加不可列舉之屬性後隨即移除再等結果
        let withInherited = (key, value, call) => {
            // eslint-disable-next-line no-extend-native -- 測試「不讀繼承鍵」須暫加於Object.prototype(不可列舉), 同步區段後即移除
            Object.defineProperty(Object.prototype, key, { configurable: true, enumerable: false, writable: true, value })
            try {
                return call()
            }
            finally {
                delete Object.prototype[key]
            }
        }
        for (let [key, value, rest] of loose) {
            let def = await WCluster.cluster(rows, rest)
            assert.notDeepStrictEqual(await WCluster.cluster(rows, { ...rest, [key]: value }), def, `前提: ${key}`)
            let p = withInherited(key, value, () => WCluster.cluster(rows, { ...rest }))
            assert.deepStrictEqual(await p, def, `繼承之${key}`)
        }
        //嚴格鍵: 繼承之無效值不被讀取(不拒); 繼承之有效值不生效
        let o = { mode: 'k-means', seed: 1, usePCA: false }
        let def = await WCluster.cluster(rows, o)
        assert.notDeepStrictEqual(await WCluster.cluster(rows, { ...o, kNumber: 3 }), def, '前提: kNumber 3不同於預設')
        assert.deepStrictEqual(await withInherited('kNumber', 3, () => WCluster.cluster(rows, { ...o })), def, '繼承之kNumber')
        assert.strictEqual(await msgOf(() => withInherited('kNumber', 'x', () => WCluster.cluster(rows, { ...o }))), null, '繼承之無效kNumber不拒')
        //(以e-means驗: k-means後端之第三方函式庫自身會讀其選項物件之繼承鍵seed, 非本庫所讀)
        assert.strictEqual(await msgOf(() => withInherited('seed', 'x', () => WCluster.cluster(rows, { mode: 'e-means', usePCA: false }))), null, '繼承之無效seed不拒')
        //PCA
        let base = await WCluster.PCA(mat, {})
        assert.notDeepStrictEqual(await WCluster.PCA(mat, { scale: false }), base, '前提: scale為false改變結果')
        assert.deepStrictEqual(await withInherited('scale', false, () => WCluster.PCA(mat, {})), base, '繼承之scale')
    })

})


describe('K3 opt.debug: 公開入口之警告(固定詞彙, 不含輸入值; opt.funLog為出口)', function() {

    let logs = []
    let funLog = (msg, info) => {
        logs.push({ msg, tag: info.fn, key: info.key, reason: info.reason })
    }

    beforeEach(function() {
        getOptReader.resetWarned() //同tag、同key每個行程只警告一次, 故每案先重設
        logs = []
    })

    it('cluster: 一般之鍵(nCompNIPALS、useMethod)給了非預期之輸入且opt.debug為true時警告, 取預設; 嚴格鍵(kNumber、seed、mode、usePCA、funDist)不警告(直接拒收)', async function() {
        let o = { kNumber: 2, nCompNIPALS: 'SECRET2', useMethod: 'SECRET4', debug: true, funLog }
        let r = await WCluster.cluster(mat, o)
        assert.deepStrictEqual(r, await WCluster.cluster(mat, { kNumber: 2 }))
        assert.deepStrictEqual(logs.map((l) => l.msg), [
            '[w-cluster cluster] invalid opt.nCompNIPALS: must be a positive integer, using default 2',
            `[w-cluster cluster] invalid opt.useMethod: must be one of 'fasterPAM', 'simple', using default 'fasterPAM'`,
        ])
        assert.ok(logs.every((l) => !l.msg.includes('SECRET') && l.reason === 'invalid'), '警告不得含輸入值')
        //嚴格鍵給了無效值: 拒收, 不警告(mode、usePCA、funDist自2026-12-15 cl1208起為嚴格鍵)
        logs = []
        assert.strictEqual(await msgOf(() => WCluster.cluster(mat, { kNumber: 'SECRET', debug: true, funLog })), MSG_K)
        assert.strictEqual(await msgOf(() => WCluster.cluster(mat, { mode: 'zzz', kNumber: 2, debug: true, funLog })), `invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'`)
        assert.strictEqual(await msgOf(() => WCluster.cluster(mat, { usePCA: 'SECRET1', kNumber: 2, debug: true, funLog })), 'invalid opt.usePCA: must be a boolean')
        assert.strictEqual(await msgOf(() => WCluster.cluster(mat, { funDist: 'SECRET3', kNumber: 2, debug: true, funLog })), 'invalid opt.funDist: must be a function')
        assert.strictEqual(logs.length, 0)
    })

    it('cluster(e-means): opt.debug、opt.funLog轉傳至e-means之選項解析, 該處之警告經同一出口; 有效之鍵不警告', async function() {
        let o = { mode: 'e-means', kNumber: 3, seed: 1, usePCA: false, nEpochs: 'SECRET1', init: 'SECRET2', debug: true, funLog }
        let r = await WCluster.cluster(rows, o)
        assert.deepStrictEqual(r, await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1, usePCA: false }))
        assert.deepStrictEqual(logs.map((l) => l.msg), [
            '[w-cluster e-means] invalid opt.nEpochs: must be a number greater than 0 and at most 1000, using default 5',
            `[w-cluster e-means] invalid opt.init: must be one of 'random', 'k-means++', using default 'random'`,
        ])
        assert.ok(logs.every((l) => !l.msg.includes('SECRET')), '警告不得含輸入值')
        logs = []
        await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1, usePCA: false, nEpochs: 3, init: 'k-means++', debug: true, funLog })
        assert.strictEqual(logs.length, 0)
    })

    it('opt.debug須恰為true才警告; 未給funLog時改以console.warn(不拋錯)', async function() {
        for (let debug of ['true', 1, false, null, undefined]) {
            await WCluster.cluster(mat, { useMethod: 'x', debug, funLog })
            await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1, usePCA: false, nEpochs: 'x', debug, funLog })
            await WCluster.PCA(mat, { scale: 'x', debug, funLog })
        }
        assert.strictEqual(logs.length, 0)
        let warns = []
        let orig = console.warn
        console.warn = (m) => {
            warns.push(m)
        }
        try {
            await WCluster.cluster(mat, { useMethod: 'SECRET', debug: true })
        }
        finally {
            console.warn = orig
        }
        assert.deepStrictEqual(warns, [`[w-cluster cluster] invalid opt.useMethod: must be one of 'fasterPAM', 'simple', using default 'fasterPAM'`])
    })

    it('PCA: 鍵給了非預期之輸入且opt.debug為true時警告, 取預設', async function() {
        let r = await WCluster.PCA(mat, { scale: 'SECRET1', nCompNIPALS: 'SECRET2', debug: true, funLog })
        assert.deepStrictEqual(r, await WCluster.PCA(mat, {}))
        assert.deepStrictEqual(logs.map((l) => l.msg), [
            '[w-cluster PCA] invalid opt.scale: must be a boolean, using default true',
            '[w-cluster PCA] invalid opt.nCompNIPALS: must be a positive integer, using default 2',
        ])
        assert.ok(logs.every((l) => !l.msg.includes('SECRET')), '警告不得含輸入值')
    })

})


describe('V11: debug、funLog晚於全部業務鍵之讀取(各鍵之值不因警告是否輸出而有先後之別)', function() {

    beforeEach(function() {
        getOptReader.resetWarned()
    })

    //mkOpt, 各鍵皆為存取器並依序記錄其讀取; 於讀debug時把其餘各鍵之值改為後值(晚於debug才讀之鍵即取到後值)
    function mkOpt(first, after) {
        let order = []
        let logs = []
        let cur = { ...first }
        let opt = {}
        for (let key of [...Object.keys(first), 'debug', 'funLog']) {
            Object.defineProperty(opt, key, {
                enumerable: true,
                get() {
                    order.push(key)
                    if (key === 'debug') {
                        cur = { ...after }
                        return true
                    }
                    return key === 'funLog' ? (msg) => logs.push(msg) : cur[key]
                },
            })
        }
        return { opt, order, logs }
    }

    //isLate, 業務鍵皆各讀一次, 其後才讀debug、funLog(各一次)
    function isLate(order, keys, label) {
        assert.deepStrictEqual(order.slice(-2), ['debug', 'funLog'], `${label}: ${order.join()}`)
        assert.deepStrictEqual(order.slice(0, -2).sort(), [...keys].sort(), `${label}: ${order.join()}`)
    }

    it('cluster: 共同鍵(mode、kNumber、usePCA、nCompNIPALS、funDist、useMethod)皆先於debug、funLog, 且取呼叫當下之值', async function() {
        let first = { mode: 'k-medoids', kNumber: 3, usePCA: false, nCompNIPALS: 'x', funDist: null, useMethod: 'simple' }
        let after = { mode: 'zzz', kNumber: 'x', usePCA: 'x', nCompNIPALS: 1, funDist: 'x', useMethod: 'x' }
        let { opt, order, logs } = mkOpt(first, after)
        assert.deepStrictEqual(await WCluster.cluster(mat, opt), await WCluster.cluster(mat, { ...first, nCompNIPALS: 2 }))
        isLate(order, Object.keys(first), 'cluster')
        assert.deepStrictEqual(logs, ['[w-cluster cluster] invalid opt.nCompNIPALS: must be a positive integer, using default 2'])
    })

    it('cluster: 模式專用鍵維持條件讀取(V11之例外): k-medoids不讀seed與e-means之鍵, k-means只多讀seed', async function() {
        let first = { mode: 'k-medoids', kNumber: 2, usePCA: false, seed: 1, nEpochs: 2, batchSize: 3, alpha0: 0.3, batchLaw: 'quality', unusedThreshold: 0.2, init: 'random' }
        let a = mkOpt(first, first)
        await WCluster.cluster(mat, a.opt)
        assert.deepStrictEqual(a.order, ['mode', 'kNumber', 'usePCA', 'debug', 'funLog'])
        //k-means之seed於mode判定後才讀, 故晚於debug、funLog(同e-means之七鍵)
        let b = mkOpt({ ...first, mode: 'k-means' }, first)
        await WCluster.cluster(mat, b.opt)
        assert.deepStrictEqual(b.order, ['mode', 'kNumber', 'usePCA', 'debug', 'funLog', 'seed'])
        let c = mkOpt({ ...first, mode: 'e-means' }, first)
        await WCluster.cluster(mat, c.opt)
        assert.deepStrictEqual(c.order, ['mode', 'kNumber', 'usePCA', 'debug', 'funLog', 'seed', 'nEpochs', 'batchSize', 'alpha0', 'batchLaw', 'unusedThreshold', 'init'])
    })

    it('PCA: scale、nCompNIPALS先於debug、funLog', async function() {
        let first = { scale: 'x', nCompNIPALS: 1 }
        let { opt, order, logs } = mkOpt(first, { scale: true, nCompNIPALS: 2 })
        assert.deepStrictEqual(await WCluster.PCA(mat, opt), await WCluster.PCA(mat, { nCompNIPALS: 1 }))
        isLate(order, Object.keys(first), 'PCA')
        assert.strictEqual(logs.length, 1)
    })

    it('e-means之parseOpt: 七鍵先於debug、funLog', function() {
        let first = { nEpochs: 'x', batchSize: 4, alpha0: 0.3, batchLaw: 'quality', unusedThreshold: 0.2, seed: 7, init: 'k-means++' }
        let { opt, order, logs } = mkOpt(first, { nEpochs: 1, batchSize: 1, alpha0: 1, batchLaw: 'auto', unusedThreshold: 0, seed: 1, init: 'random' })
        assert.deepStrictEqual(parseOpt(opt), { ...first, nEpochs: 5 })
        isLate(order, Object.keys(first), 'parseOpt')
        assert.strictEqual(logs.length, 1)
    })

    it('pamMedoids(maxIter、tol)、claraMedoids(seed、nSamples、sampleSize、maxIter、tol): 皆先於debug、funLog', function() {
        let fun = (i, j) => Math.abs(rows[i][0] - rows[j][0]) + Math.abs(rows[i][1] - rows[j][1])
        let p1 = { maxIter: 'x', tol: 0.5 }
        let p = mkOpt(p1, { maxIter: 0, tol: 0 })
        assert.deepStrictEqual(pamMedoids(20, fun, 3, p.opt), pamMedoids(20, fun, 3, { tol: 0.5 }))
        isLate(p.order, Object.keys(p1), 'pamMedoids')
        assert.strictEqual(p.logs.length, 1)
        let c1 = { seed: 3, nSamples: 'x', sampleSize: 12, maxIter: 50, tol: 0.5 }
        let c = mkOpt(c1, { seed: 4, nSamples: 1, sampleSize: 4, maxIter: 0, tol: 0 })
        assert.deepStrictEqual(claraMedoids(20, fun, 3, c.opt), claraMedoids(20, fun, 3, { seed: 3, sampleSize: 12, maxIter: 50, tol: 0.5 }))
        isLate(c.order, Object.keys(c1), 'claraMedoids')
        assert.strictEqual(c.logs.length, 1)
    })

})
