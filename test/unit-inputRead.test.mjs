import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import WCluster from '../src/WCluster.mjs'
import { phiBitset } from '../src/phiBitset.mjs'
import { jaccardBitset, packBits } from '../src/jaccardBitset.mjs'
import { pamMedoids } from '../src/pamMedoids.mjs'
import { claraMedoids } from '../src/claraMedoids.mjs'


//規格來源(規則帳本 R-MAT-01、R-JB-01、R-PHI-01; README之輸入說明):
//  1) 須為陣列之外層輸入(cluster與PCA之data、jaccardBitset與phiBitset之rows)以Array.isArray判定: 自設標籤之真陣列照收, 仿冒標籤之物件拒收
//  2) 外層與各列之length各只讀一次且須為合法之陣列長度(0至2^32-1之整數)並不小於實際長度(以wsemi arrLength讀取), 不合者視為非陣列
//  3) 讀取列、列之length、各格時拋錯者, 一律為固定訊息, 不外露讀取所拋之訊息
//  4) packBits(v)之v須為陣列或型別陣列: 字串、{ length }等類陣列拒收(晚於1.0.119)

const SECRET = 'trap-message'
const MODES = ['k-medoids', 'k-means', 'e-means']
const BITSETS = { jaccardBitset, phiBitset }
const BAD_LENS = ['0', '2', 1.5, -1, NaN, Infinity, 2 ** 32, null, undefined]


async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


//lenArr, 包裝arr而回報length為len之陣列
let lenArr = (arr, len) => new Proxy(arr, { get: (t, k) => (k === 'length' ? len : t[k]) })


//trapArr, 讀取指定之鍵時拋錯之陣列
let trapArr = (arr, key) => new Proxy(arr, {
    get: (t, k) => {
        if (k === key) {
            throw new Error(SECRET)
        }
        return t[k]
    },
})


//countArr, 記錄各鍵讀取次數之陣列(只計length與索引)
let countArr = (arr, cnt) => new Proxy(arr, {
    get: (t, k) => {
        if (typeof k === 'string') {
            cnt[k] = (cnt[k] || 0) + 1
        }
        return t[k]
    },
})


describe('外層輸入以Array.isArray判定(cluster、PCA、jaccardBitset、phiBitset一致)', function() {

    let tagged = (arr) => Object.defineProperty(arr, Symbol.toStringTag, { value: 'Custom' })
    let fake = (arr) => Object.assign(Object.create({ [Symbol.toStringTag]: 'Array' }), arr, { length: arr.length })

    it('自設標籤之真陣列照收, 結果同一般陣列', async function() {
        assert.equal(Object.prototype.toString.call(tagged([])), '[object Custom]')
        let bits = [[1, 0, 1], [0, 1, 1]]
        for (let [name, f] of Object.entries(BITSETS)) {
            assert.deepEqual(f(tagged(bits.slice())).data, f(bits).data, name)
        }
        let mat = [[1, 2], [1.5, 2.5], [9, 3], [9.5, 4]]
        assert.deepEqual(await WCluster.PCA(tagged(mat.slice())), await WCluster.PCA(mat))
        for (let mode of MODES) {
            let opt = { mode, kNumber: 2, seed: 1 }
            assert.deepEqual(await WCluster.cluster(tagged(mat.slice()), opt), await WCluster.cluster(mat, opt), mode)
        }
    })

    it('仿冒陣列標籤之物件拒收, 訊息同非陣列', async function() {
        assert.equal(Object.prototype.toString.call(fake([1])), '[object Array]')
        for (let [name, f] of Object.entries(BITSETS)) {
            assert.equal(await msgOf(() => f(fake([[1, 0], [0, 1]]))), 'invalid rows: must be an array', name)
        }
        let mat = [[1, 2], [1.5, 2.5], [9, 3], [9.5, 4]]
        assert.equal(await msgOf(() => WCluster.PCA(fake(mat))), 'data is not eff. array')
        assert.equal(await msgOf(() => WCluster.cluster(fake(mat), { kNumber: 2 })), 'data is not eff. array')
    })

    it('已撤銷之Proxy拒收, 訊息同非陣列', async function() {
        let p = Proxy.revocable([[1, 0], [0, 1]], {})
        p.revoke()
        for (let [name, f] of Object.entries(BITSETS)) {
            assert.equal(await msgOf(() => f(p.proxy)), 'invalid rows: must be an array', name)
        }
        assert.equal(await msgOf(() => WCluster.PCA(p.proxy)), 'data is not eff. array')
        assert.equal(await msgOf(() => WCluster.cluster(p.proxy)), 'data is not eff. array')
    })

})


describe('jaccardBitset、phiBitset: length須為合法之陣列長度且各只讀一次', function() {

    for (let [name, f] of Object.entries(BITSETS)) {

        it(`${name}: 外層或某列之length非合法之陣列長度者視為非陣列`, async function() {
            for (let len of BAD_LENS) {
                assert.equal(await msgOf(() => f(lenArr([[1, 0], [0, 1]], len))), 'invalid rows: must be an array', String(len))
                assert.equal(await msgOf(() => f([lenArr([1, 0], len), [0, 1]])), 'invalid rows[0]: must be an array', String(len))
                assert.equal(await msgOf(() => f([[1, 0], lenArr([0, 1], len)])), 'invalid rows[1]: must be an array', String(len))
            }
        })

        it(`${name}: 外層與各列之length、各列、各格皆只讀一次`, function() {
            let outer = {}
            let r0 = {}
            let r1 = {}
            let bits0 = Array.from({ length: 33 }, (_, i) => (i % 3 === 0 ? 1 : 0))
            let bits1 = Array.from({ length: 33 }, (_, i) => (i % 2 === 0 ? 1 : 0))
            let r = f(countArr([countArr(bits0, r0), countArr(bits1, r1)], outer))
            assert.deepEqual(r.data, f([bits0, bits1]).data)
            assert.deepEqual(outer, { length: 1, 0: 1, 1: 1 })
            for (let c of [r0, r1]) {
                assert.equal(Object.keys(c).length, 34)
                assert.ok(Object.values(c).every((v) => v === 1), JSON.stringify(c))
            }
        })

        it(`${name}: 讀取外層之length、列、列之length、某格時拋錯者為固定訊息`, async function() {
            assert.equal(await msgOf(() => f(trapArr([[1, 0], [0, 1]], 'length'))), 'invalid rows: must be an array')
            assert.equal(await msgOf(() => f(trapArr([[1, 0], [0, 1]], '1'))), 'invalid rows[1]: must be an array')
            assert.equal(await msgOf(() => f([[1, 0], trapArr([0, 1], 'length')])), 'invalid rows[1]: must be an array')
            assert.equal(await msgOf(() => f([[1, 0], trapArr([0, 1], '1')])), 'invalid rows[1][1]: must be 0 or 1')
        })

    }

    it('packBits: length只讀一次, 非合法之陣列長度者拒收, 讀取拋錯者為固定訊息', async function() {
        let c = {}
        assert.deepEqual(packBits(countArr([1, 0, 1], c)), [5])
        assert.equal(c.length, 1)
        for (let len of BAD_LENS) {
            assert.equal(await msgOf(() => packBits(lenArr([1, 0], len))), 'invalid v: must be an array', String(len))
        }
        assert.equal(await msgOf(() => packBits(trapArr([1, 0], 'length'))), 'invalid v: must be an array')
        assert.equal(await msgOf(() => packBits(trapArr([1, 0], '1'))), 'invalid v[1]: must be 0 or 1')
    })

    it('packBits: 只收陣列與型別陣列; 字串與類陣列拒收(其元素皆為0、1者亦然)', async function() {
        let args = (function() {
            return arguments
        })(1, 0, 1)
        let bads = ['101', '', Object('101'), { length: 3, 0: 1, 1: 0, 2: 1 }, { length: 0 }, { length: 2, 0: 1, 1: 0, [Symbol.toStringTag]: 'Array' }, args, new DataView(new ArrayBuffer(3)), new ArrayBuffer(3), null, undefined, 3, {}]
        for (let v of bads) {
            assert.equal(await msgOf(() => packBits(v)), 'invalid v: must be an array', Object.prototype.toString.call(v))
        }
        for (let v of [[1, 0, 1], ['1', '0', '1'], Uint8Array.of(1, 0, 1), Float64Array.of(1, 0, 1), Buffer.from([1, 0, 1]), Object.freeze([1, 0, 1])]) {
            assert.deepEqual(packBits(v), [5], Object.prototype.toString.call(v))
        }
        assert.deepEqual(packBits([]), [])
        assert.deepEqual(packBits(new Uint8Array(0)), [])
    })

})


describe('length小於實際長度(少報)者拒收, 不靜默略去其後之列或格', function() {

    let mat = () => [[1, 2, 4], [1.5, 2.5, 3], [9, 3, 1], [9.5, 4, 2]]
    let bits = () => [[1, 0, 1], [0, 1, 1]]

    it('jaccardBitset、phiBitset、packBits', async function() {
        for (let len of [0, 1]) {
            for (let [name, f] of Object.entries(BITSETS)) {
                assert.equal(await msgOf(() => f(lenArr(bits(), len))), 'invalid rows: must be an array', `${name} ${len}`)
                assert.equal(await msgOf(() => f(bits().map((r) => lenArr(r, len)))), 'invalid rows[0]: must be an array', `${name} ${len}`)
                assert.equal(await msgOf(() => f([bits()[0], lenArr(bits()[1], len)])), 'invalid rows[1]: must be an array', `${name} ${len}`)
            }
            assert.equal(await msgOf(() => packBits(lenArr([1, 0, 1], len))), 'invalid v: must be an array', String(len))
        }
    })

    it('cluster(三種mode)、PCA', async function() {
        for (let len of [0, 2]) {
            assert.equal(await msgOf(() => WCluster.PCA(lenArr(mat(), len))), 'data is not eff. array', String(len))
            assert.equal(await msgOf(() => WCluster.PCA(mat().map((r) => lenArr(r, len)))), 'invalid data[0]: must be an array', String(len))
            for (let mode of MODES) {
                let run = (data) => msgOf(() => WCluster.cluster(data, { mode, kNumber: 1, seed: 1, usePCA: false }))
                assert.equal(await run(lenArr(mat(), len)), 'data is not eff. array', `${mode} ${len}`)
                assert.equal(await run(mat().map((r) => lenArr(r, len))), 'invalid data[0]: must be an array', `${mode} ${len}`)
            }
            assert.equal(await msgOf(() => WCluster.cluster(lenArr([{ a: 1 }, { a: 2 }, { a: 9 }], len), { kNumber: 1 })), 'data is not eff. array', String(len))
        }
    })

    it('照實回報之代理物件、大於實際長度(多報)者: 前者照算, 後者於取不到之列或格拒收', async function() {
        for (let [name, f] of Object.entries(BITSETS)) {
            assert.deepEqual(f(lenArr(bits().map((r) => lenArr(r, 3)), 2)).data, f(bits()).data, name)
            assert.equal(await msgOf(() => f(lenArr(bits(), 3))), 'invalid rows[2]: must be an array', name)
            assert.equal(await msgOf(() => f(bits().map((r) => lenArr(r, 4)))), 'invalid rows[0][3]: must be 0 or 1', name)
        }
        assert.deepEqual(await WCluster.PCA(lenArr(mat(), 4)), await WCluster.PCA(mat()))
        assert.equal(await msgOf(() => WCluster.PCA(lenArr(mat(), 5))), 'invalid data[4]: must be an array')
        assert.equal(await msgOf(() => packBits(lenArr([1, 0], 3))), 'invalid v[2]: must be 0 or 1')
    })

    it('型別陣列之列以其實際長度計, 不受自訂之length屬性影響; 型別陣列不得為外層', async function() {
        let own = (len) => Object.defineProperty(Uint8Array.of(1, 0, 1), 'length', { value: len })
        for (let [name, f] of Object.entries(BITSETS)) {
            assert.deepEqual(f([own(1), [0, 1, 1]]).data, f(bits()).data, name)
            assert.equal(await msgOf(() => f(Uint8Array.of(1, 0))), 'invalid rows: must be an array', name)
        }
        assert.equal(await msgOf(() => WCluster.PCA(Uint8Array.of(1, 0))), 'data is not eff. array')
        assert.equal(await msgOf(() => WCluster.cluster(Uint8Array.of(1, 0), { kNumber: 1 })), 'data is not eff. array')
    })

})


describe('cluster、PCA: 讀取資料時拋錯者為固定訊息, 不外露讀取所拋之訊息', function() {

    let mat = () => [[1, 2], [1.5, 2.5], [9, 3], [9.5, 4]]

    it('PCA: 讀取列、列之length、某格時拋錯', async function() {
        assert.equal(await msgOf(() => WCluster.PCA(trapArr(mat(), '2'))), 'invalid data[2]: must be an array')
        assert.equal(await msgOf(() => WCluster.PCA([...mat(), trapArr([1, 2], 'length')])), 'invalid data[4]: must be an array')
        assert.equal(await msgOf(() => WCluster.PCA([trapArr([1, 2], 'length'), ...mat()])), 'invalid data[0]: must be an array')
        assert.equal(await msgOf(() => WCluster.PCA([...mat(), trapArr([1, 2], '1')])), 'invalid data[4][1]: must be a valid number')
    })

    it('cluster(三種mode): 陣列列', async function() {
        for (let mode of MODES) {
            let run = (data) => msgOf(() => WCluster.cluster(data, { mode, kNumber: 2, seed: 1, usePCA: false }))
            assert.equal(await run(trapArr(mat(), '2')), 'data is not of the same type', mode)
            assert.equal(await run([...mat(), trapArr([1, 2], 'length')]), 'invalid data[4]: must be an array', mode)
            assert.equal(await run([...mat(), trapArr([1, 2], '0')]), 'invalid data[4][0]: must be a valid number', mode)
            assert.equal(await msgOf(() => WCluster.cluster(trapArr([[1, 2]], '0'), { mode, kNumber: 1, seed: 1 })), 'invalid data[0]: must be an array', mode)
        }
    })

    it('cluster(物件陣列): 某欄之存取器或查鍵時拋錯者該欄為無效欄位而略過; 皆無效者為既有之固定訊息', async function() {
        let bad = (o) => Object.defineProperty(o, 'b', {
            enumerable: true,
            configurable: true,
            get: () => {
                throw new Error(SECRET)
            },
        })
        let rows = () => [{ a: 1, b: 2 }, { a: 2, b: 2 }, { a: 9, b: 3 }, bad({ a: 10 })]
        let r = await WCluster.cluster(rows(), { kNumber: 2, usePCA: false })
        assert.deepEqual(r.keys, ['a'])
        assert.deepEqual(r.ginds.slice().sort((a, b) => a[0] - b[0]), [[0, 1], [2, 3]])
        assert.equal(await msgOf(() => WCluster.cluster([{ b: 1 }, bad({})], { kNumber: 1, usePCA: false })), 'data has no effective numeric column')
    })

    it('cluster(物件陣列): 查某欄是否為自有欄位時拋錯者, 該欄略過(其值雖可讀)', async function() {
        let bad = () => new Proxy({ a: 1, b: 2 }, {
            getOwnPropertyDescriptor: (t, k) => {
                if (k === 'b') {
                    throw new Error(SECRET)
                }
                return Reflect.getOwnPropertyDescriptor(t, k)
            },
        })
        assert.equal(bad().b, 2) //前提: 值可讀, 只有查鍵時拋錯
        for (let ind of [1, 2]) {
            let rows = [{ a: 2, b: 5 }, { a: 9, b: 7 }]
            rows.splice(ind, 0, bad())
            assert.deepEqual((await WCluster.cluster(rows, { kNumber: 2, usePCA: false })).keys, ['a'], String(ind))
        }
    })

    it('cluster(物件陣列): 取鍵、查鍵時拋錯(不論發生於第幾次)皆為既有之固定訊息或略過該欄', async function() {
        const OKS = [null, 'data has no effective numeric column', 'data is not of the same type']
        for (let trap of ['ownKeys', 'getOwnPropertyDescriptor']) {
            for (let ind of [0, 1]) {
                let seen = new Set()
                for (let okTimes = 0; okTimes < 12; okTimes++) {
                    let cnt = 0
                    let row = new Proxy({ a: 1, b: 2 }, {
                        [trap]: (t, ...args) => {
                            cnt++
                            if (cnt > okTimes) {
                                throw new Error(SECRET)
                            }
                            return Reflect[trap](t, ...args)
                        },
                    })
                    let rows = [{ a: 2, b: 5 }, { a: 9, b: 7 }]
                    rows.splice(ind, 0, row)
                    let m = await msgOf(() => WCluster.cluster(rows, { kNumber: 2, usePCA: false }))
                    assert.ok(OKS.includes(m), `${trap} ${ind} ${okTimes}: ${m}`)
                    seen.add(m)
                }
                assert.ok(seen.has(null) && seen.size > 1, `前提: 拋錯與未拋錯皆已發生(${trap} ${ind})`)
            }
        }
    })

})


describe('輸入判定之接線守門(原始碼掃描)', function() {

    let dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
    let codeOf = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/.*$/gm, '')
    let files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()
    let hits = (re) => files.flatMap((f) => (codeOf(f).match(re) || []).map(() => f))

    it('掃描範圍與樣式自測', function() {
        assert.ok(files.length >= 12, `掃描檔數 ${files.length}`)
        assert.deepEqual(hits(/\bfunction arrLenOf\(/g), ['WClusterCheckMat.mjs'])
        assert.deepEqual(hits(/\bfunction rowOf\(/g), ['WClusterCheckMat.mjs'])
    })

    it('長度一律以wsemi arrLength讀取, 不自寫', function() {
        assert.deepEqual(hits(/\barrLength\(/g), ['WClusterCheckMat.mjs', 'WClusterCheckMat.mjs', 'jaccardBitset.mjs'])
        assert.deepEqual(hits(/\b(lenOf|isArrLen|ARR_LEN_MAX)\b/g), [])
        assert.equal((fs.readFileSync(path.join(dir, 'WClusterCheckMat.mjs'), 'utf8').match(/import arrLength from 'wsemi\/src\/arrLength\.mjs'/g) || []).length, 1)
    })

    it('不重複抽樣以wsemi randomIntsNdpRange取得, 不自寫', function() {
        assert.deepEqual(hits(/\brandomIntsNdpRange\(/g), ['claraMedoids.mjs', 'claraMedoids.mjs'])
        assert.deepEqual(hits(/\bsampleWithout\b/g), [])
    })

    it('外層輸入一律經arrLenOf(Array.isArray); isarr只用於cluster之列之種類判定', function() {
        assert.deepEqual(hits(/\bisarr\(/g), ['WClusterCore.mjs'])
        assert.deepEqual(hits(/\barrLenOf\(/g), ['WClusterCheckMat.mjs', 'WClusterCheckMat.mjs', 'jaccardBitset.mjs', 'phiBitset.mjs'])
    })

    it('列之形狀一律經rowOf; 各格之isenum與轉值一律經numAt', function() {
        assert.deepEqual(hits(/\browOf\(/g), ['WClusterCheckMat.mjs', 'WClusterCheckMat.mjs', 'jaccardBitset.mjs', 'phiBitset.mjs'])
        assert.deepEqual(hits(/\bisArrOrTypedArr\(/g), ['WClusterCheckMat.mjs'])
        assert.deepEqual(hits(/\bnumAt\(/g), ['WClusterCheckMat.mjs', 'WClusterCheckMat.mjs', 'WClusterCore.mjs', 'jaccardBitset.mjs', 'phiBitset.mjs'])
    })

    it('選項與參數之判型用wsemi已提供之讀取(rd.strictBol、rd.strictFun、rd.enum、chkValue), 不自寫', function() {
        assert.deepEqual(hits(/\brd\.strict\(/g), [])
        assert.deepEqual(hits(/\brd\.strictBol\(/g), ['WClusterCore.mjs'])
        assert.deepEqual(hits(/\brd\.strictFun\(/g), ['WClusterCore.mjs'])
        assert.deepEqual(hits(/\brd\.enum\(/g), ['WClusterCore.mjs', 'WEmeans.mjs', 'WEmeans.mjs'])
        assert.deepEqual(hits(/typeof \w+ [!=]== 'function'/g), [])
        assert.deepEqual(hits(/\bchkValue\(/g), ['pamMedoids.mjs', 'pamMedoids.mjs'])
    })

    it('pamMedoids、claraMedoids: n與funDist之拒收訊息不變', async function() {
        let bads = [0, -1, 1.5, NaN, Infinity, 'x', '', null, undefined, true, [], {}, 5n]
        for (let v of bads) {
            assert.equal(await msgOf(() => pamMedoids(v, () => 1, 1)), 'invalid n: must be a positive integer', String(v))
            assert.equal(await msgOf(() => claraMedoids(v, () => 1, 1)), 'invalid n: must be a positive integer', String(v))
        }
        for (let v of [null, undefined, 1, 'x', {}, [], true]) {
            assert.equal(await msgOf(() => pamMedoids(3, v, 1)), 'invalid funDist: must be a function', String(v))
            assert.equal(await msgOf(() => claraMedoids(3, v, 1)), 'invalid funDist: must be a function', String(v))
        }
        assert.deepEqual(pamMedoids(' 3 ', (i, j) => Math.abs(i - j), 1), pamMedoids(3, (i, j) => Math.abs(i - j), 1))
    })

})
