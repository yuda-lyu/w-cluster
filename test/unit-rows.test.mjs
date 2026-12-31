import assert from 'assert/strict'
import WCluster from '../src/WCluster.mjs'
import checkMat from '../src/WClusterCheckMat.mjs'


//規格來源: README與JSDoc之data說明、跨套件規格〈輸入參數之檢測機制〉K4(檢測之值即使用之值)、K9與V19(固定訊息, 只帶位置)
//  1) 列之種類: 物件列(含空物件)取有效欄位, 無任何有效欄位則 data has no effective numeric column; 陣列列之無效一律為帶位置之訊息(單列亦然)
//  2) 列之取得: 呼叫當下取定外層陣列之各列, 其後對外層陣列之替換、刪除、增加皆不影響結果; gltdt為使用者原列之同一參照
//  3) 僅1列時須明給kNumber為1

const MODES = ['k-medoids', 'k-means', 'e-means']
const MSG_EFF = 'data is not eff. array'
const MSG_TYPE = 'data is not of the same type'
const MSG_COL = 'data has no effective numeric column'
const MSG_ARR = (i) => `invalid data[${i}]: must be an array`
const MSG_EMPTY = 'invalid data[0]: must be a non-empty array'
const MSG_CELL = (i, j) => `invalid data[${i}][${j}]: must be a valid number`


//msgOf, 呼叫並回傳拋出或reject之訊息(未拋錯回null)
async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


//各列各欄之值逐筆相異; 前3列與後3列各為一群
const MAT = () => [[1.1, 2.3], [1.2, 1.9], [0.7, 2.1], [51.3, 62.2], [52.4, 61.9], [50.6, 60.8]]
const LTDT = () => MAT().map((r, i) => ({ name: `n${i}`, a: r[0], b: r[1] }))


describe('列之種類與錯誤訊息: 單列', function() {

    //[名稱, 列, cluster之訊息, PCA之訊息]
    const ONE = [
        ['空陣列', () => [], MSG_EMPTY, MSG_EMPTY],
        ['[null]', () => [null], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        ['[undefined]', () => [undefined], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        ['[NaN]', () => [NaN], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        [`['']`, () => [''], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        ['[[]]', () => [[]], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        ['[{}]', () => [{}], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        [`['x']`, () => ['x'], MSG_CELL(0, 0), MSG_CELL(0, 0)],
        ['[1, null]', () => [1, null], MSG_CELL(0, 1), MSG_CELL(0, 1)],
        ['null', () => null, MSG_ARR(0), MSG_ARR(0)],
        ['undefined', () => undefined, MSG_ARR(0), MSG_ARR(0)],
        ['NaN', () => NaN, MSG_ARR(0), MSG_ARR(0)],
        [`''`, () => '', MSG_ARR(0), MSG_ARR(0)],
        ['5', () => 5, MSG_ARR(0), MSG_ARR(0)],
        [`'abc'`, () => 'abc', MSG_ARR(0), MSG_ARR(0)],
        ['Date', () => new Date(0), MSG_ARR(0), MSG_ARR(0)],
        ['空物件', () => ({}), MSG_COL, MSG_ARR(0)],
        ['僅繼承鍵之物件', () => Object.create({ a: 1 }), MSG_COL, MSG_ARR(0)],
        ['無數值欄之物件', () => ({ a: 'x' }), MSG_COL, MSG_ARR(0)],
    ]
    for (let [name, mk, wantC, wantP] of ONE) {
        it(`僅1列且該列為${name}: cluster(三種mode、usePCA開關)為 ${wantC}; PCA為 ${wantP}`, async function() {
            for (let mode of MODES) {
                for (let usePCA of [false, true]) {
                    assert.equal(await msgOf(() => WCluster.cluster([mk()], { mode, kNumber: 1, seed: 1, usePCA })), wantC, `${mode} usePCA=${usePCA}`)
                }
            }
            assert.equal(await msgOf(() => WCluster.PCA([mk()], { nCompNIPALS: 1 })), wantP)
        })
    }

    it('cluster之型別陣列列不收: 僅1列者為帶位置之訊息, 多列者維持 data is not of the same type', async function() {
        let f = () => Float64Array.from([1, 2])
        assert.equal(await msgOf(() => WCluster.cluster([f()], { kNumber: 1, usePCA: false })), MSG_ARR(0))
        assert.equal(await msgOf(() => WCluster.cluster([f(), f()], { kNumber: 1, usePCA: false })), MSG_TYPE)
    })

    it('外層非陣列或無任何列: 兩入口皆為 data is not eff. array', async function() {
        for (let v of [[], {}, null, undefined, 123, 'abc', true, Float64Array.from([1, 2, 3]), new Map([[0, [1]]])]) {
            assert.equal(await msgOf(() => WCluster.cluster(v, { kNumber: 1 })), MSG_EFF)
            assert.equal(await msgOf(() => WCluster.PCA(v)), MSG_EFF)
        }
    })

    it('外層之length讀取拋錯: 兩入口皆為 data is not eff. array(不外露陷阱之訊息)', async function() {
        let mk = () => new Proxy([[1, 2], [3, 4]], {
            get(target, key, recv) {
                if (key === 'length') {
                    throw new Error('SECRET')
                }
                return Reflect.get(target, key, recv)
            },
        })
        assert.equal(await msgOf(() => WCluster.cluster(mk(), { kNumber: 1, usePCA: false })), MSG_EFF)
        assert.equal(await msgOf(() => WCluster.PCA(mk())), MSG_EFF)
        assert.equal(await msgOf(() => checkMat(mk())), MSG_EFF)
    })

})


describe('列之種類與錯誤訊息: 多列', function() {

    let cl = (data) => msgOf(() => WCluster.cluster(data, { mode: 'k-means', kNumber: 1, seed: 1, usePCA: false }))

    it('物件陣列含空物件列(首列、中間列、末列、全部)或僅繼承鍵之列: data has no effective numeric column', async function() {
        let a = { a: 1, b: 2 }
        let b = { a: 2, b: 5 }
        assert.equal(await cl([{}, a, b]), MSG_COL)
        assert.equal(await cl([a, {}, b]), MSG_COL)
        assert.equal(await cl([a, b, {}]), MSG_COL)
        assert.equal(await cl([{}, {}]), MSG_COL)
        assert.equal(await cl([a, Object.create({ a: 1, b: 2 })]), MSG_COL)
        //對照: 各列皆有之欄照常可用
        assert.equal(await cl([a, b]), null)
    })

    it('陣列列含空陣列或單格無效之列: 帶列位置之訊息(不為 data is not of the same type)', async function() {
        assert.equal(await cl([[], [], []]), MSG_EMPTY)
        assert.equal(await cl([[1, 2], [], [3, 4]]), 'invalid data[1]: must have the same length as data[0]')
        assert.equal(await cl([[1], [null], [3]]), MSG_CELL(1, 0))
        assert.equal(await cl([[1], [2], ['']]), MSG_CELL(2, 0))
        assert.equal(await cl([[NaN], [1]]), MSG_CELL(0, 0))
    })

    it('陣列列與物件列混用、或含非陣列非物件之列: data is not of the same type', async function() {
        for (let bad of [{ a: 1, b: 2 }, {}, null, undefined, 5, 'abc', new Date(0), () => 1, new Map()]) {
            assert.equal(await cl([[1, 2], bad]), MSG_TYPE)
            assert.equal(await cl([bad, [1, 2]]), MSG_TYPE)
        }
        assert.equal(await cl([{ a: 1 }, null]), MSG_TYPE)
        assert.equal(await cl([5, 6]), MSG_TYPE)
    })

    it('錯誤之先後不變: opt之嚴格鍵無效先於列之種類不一致', async function() {
        assert.equal(await msgOf(() => WCluster.cluster([[1, 2], null], { mode: 'zzz' })), `invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'`)
        assert.equal(await msgOf(() => WCluster.cluster([[1, 2], null], { kNumber: 3 })), 'invalid opt.kNumber: must be an integer from 1 to the number of data rows')
        assert.equal(await msgOf(() => WCluster.cluster([[1, 2], null], { kNumber: 2 })), MSG_TYPE)
    })

    it('讀鍵即拋錯之物件列不視為物件列, 訊息固定(不外露陷阱之訊息)', async function() {
        let mk = () => new Proxy({ a: 1 }, {
            ownKeys() {
                throw new Error('SECRET')
            },
        })
        assert.equal(await cl([mk()]), MSG_ARR(0))
        assert.equal(await cl([mk(), { a: 1 }]), MSG_TYPE)
    })

    it('超大之稀疏外層陣列: 於首列即判定種類不符而拒, 不逐一走訪', async function() {
        //以Proxy回報length為2^32-1(底層無元素), 索引之讀取與查詢合計逾10次即拋: 判定若走訪全部, 立即以他訊息失敗而不耗時
        let count = 0
        let touch = (k) => {
            if (typeof k === 'string' && /^\d+$/.test(k)) {
                count++
                if (count > 10) {
                    throw new Error('walks too many rows')
                }
            }
        }
        let data = new Proxy([], {
            get(t, k) {
                touch(k)
                return k === 'length' ? 4294967295 : t[k]
            },
            has(t, k) {
                touch(k)
                return k in t
            },
        })
        assert.equal(await cl(data), MSG_TYPE)
        assert.equal(count, 1)
    })

})


describe('K4: 列於呼叫當下取定(呼叫後改動外層陣列不影響結果)', function() {

    const EDITS = [
        ['替換', (d, x) => {
            d[0] = x
            d[4] = x
        }],
        ['刪除(清空)', (d) => {
            d.length = 0
        }],
        ['刪除(移除首列)', (d) => {
            d.shift()
        }],
        ['增加(插入於首)', (d, x) => {
            d.unshift(x)
        }],
        ['增加(附加於末)', (d, x) => {
            d.push(x)
        }],
    ]

    for (let [name, mk, x] of [['純數據陣列', MAT, [999, 999]], ['物件陣列', LTDT, { name: 'x', a: 999, b: 999 }]]) {
        for (let [en, edit] of EDITS) {
            it(`${name}, 呼叫後${en}: ginds、gmat、gltdt與未改動者相同, 且gltdt為呼叫當下之原列(同一參照)`, async function() {
                for (let mode of MODES) {
                    for (let usePCA of [false, true]) {
                        let opt = { mode, kNumber: 2, seed: 1, usePCA }
                        let want = await WCluster.cluster(mk(), opt)
                        let data = mk()
                        let orig = data.slice()
                        let p = WCluster.cluster(data, opt)
                        edit(data, x)
                        let r = await p
                        let label = `${mode} usePCA=${usePCA}`
                        assert.deepEqual(r, want, label)
                        r.ginds.forEach((inds, g) => {
                            inds.forEach((ind, q) => {
                                assert.ok(r.gltdt[g][q] === orig[ind], `${label}: gltdt為原列之同一參照`)
                            })
                        })
                        assert.equal(r.ginds.flat().length, 6, label)
                    }
                }
            })
        }
    }

    it('呼叫後改動opt(替換、刪除、增加鍵)不影響結果', async function() {
        for (let mode of MODES) {
            let mk = () => ({ mode, kNumber: 2, seed: 1, usePCA: false, funDist: null, useMethod: 'simple' })
            let want = await WCluster.cluster(MAT(), mk())
            let opt = mk()
            let p = WCluster.cluster(MAT(), opt)
            opt.mode = 'zzz'
            opt.kNumber = 1
            opt.funDist = () => NaN
            delete opt.seed
            opt.nEpochs = 0.1
            assert.deepEqual(await p, want, mode)
        }
    })

    it('PCA: 呼叫後改動data(替換、刪除、增加)與opt不影響結果', async function() {
        let want = await WCluster.PCA(MAT(), { nCompNIPALS: 2, scale: false })
        for (let [en, edit] of EDITS) {
            let data = MAT()
            let opt = { nCompNIPALS: 2, scale: false }
            let p = WCluster.PCA(data, opt)
            edit(data, [999, 999])
            opt.scale = true
            opt.nCompNIPALS = 1
            assert.deepEqual(await p, want, en)
        }
    })

    it('外層之length與各列各只讀一次(讀得之列即分群與gltdt所用之列)', async function() {
        for (let mk of [MAT, LTDT]) {
            for (let usePCA of [false, true]) {
                let cnt = {}
                let data = new Proxy(mk(), {
                    get(target, key, recv) {
                        if (typeof key === 'string') {
                            cnt[key] = (cnt[key] || 0) + 1
                        }
                        return Reflect.get(target, key, recv)
                    },
                })
                let opt = { mode: 'k-means', kNumber: 2, seed: 1, usePCA }
                assert.deepEqual(await WCluster.cluster(data, opt), await WCluster.cluster(mk(), opt))
                assert.deepEqual(cnt, { length: 1, 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 })
            }
        }
    })

})


describe('僅1列之資料: 須明給kNumber為1(預設2不因列數而改)', function() {

    it('未給kNumber: k-medoids、k-means皆reject; e-means以列數為上限而得1群', async function() {
        for (let useMethod of ['fasterPAM', 'simple']) {
            assert.ok(await msgOf(() => WCluster.cluster([[1, 2]], { mode: 'k-medoids', usePCA: false, useMethod })) !== null, useMethod)
        }
        assert.ok(await msgOf(() => WCluster.cluster([[1, 2]], { mode: 'k-means', usePCA: false, seed: 1 })) !== null)
        assert.deepEqual((await WCluster.cluster([[1, 2]], { mode: 'e-means', usePCA: false, seed: 1 })).ginds, [[0]])
    })

    it('明給kNumber為1且usePCA為false: k-medoids(fasterPAM)、k-means、e-means皆得1群', async function() {
        for (let mode of MODES) {
            let r = await WCluster.cluster([[1, 2]], { mode, kNumber: 1, usePCA: false, seed: 1 })
            assert.deepEqual(r.ginds, [[0]], mode)
            assert.deepEqual(r.gmat, [[[1, 2]]], mode)
        }
    })

})


describe('simple後端之kNumber須小於列數', function() {
    //README: useMethod: 'simple' needs a kNumber smaller than the number of rows; otherwise the promise is rejected with ...
    let msg = `invalid opt.kNumber: must be less than the number of data rows when opt.useMethod is 'simple'`
    let data = [[0, 0], [1, 0], [10, 10], [11, 10]]

    it('等於列數(含僅1列、數字字串、usePCA真假): 以Error拒收而非第三方套件之字串', async function() {
        for (let [rows, kNumber] of [[data, 4], [data, '4'], [[[1, 2]], 1]]) {
            for (let usePCA of [true, false]) {
                let err = null
                try {
                    await WCluster.cluster(rows, { mode: 'k-medoids', useMethod: 'simple', kNumber, usePCA })
                }
                catch (e) {
                    err = e
                }
                assert.ok(err instanceof Error, `${rows.length}列 ${usePCA}`)
                assert.strictEqual(err.message, msg, `${rows.length}列 ${usePCA}`)
            }
        }
    })

    it('少1群即收; fasterPAM與其他mode於等於列數時照收, 不受useMethod影響', async function() {
        let r = await WCluster.cluster(data, { mode: 'k-medoids', useMethod: 'simple', kNumber: 3, usePCA: false })
        assert.strictEqual(r.ginds.length, 3)
        for (let opt of [{ mode: 'k-medoids', useMethod: 'fasterPAM' }, { mode: 'k-means', useMethod: 'simple' }, { mode: 'e-means', useMethod: 'simple' }]) {
            let r = await WCluster.cluster(data, { ...opt, kNumber: 4, usePCA: false, seed: 1 })
            assert.deepStrictEqual(r.ginds.flat().sort((a, b) => a - b), [0, 1, 2, 3], opt.mode)
        }
    })

    it('資料無效而列數不多於kNumber(未給即為2)時: 先報資料之錯誤, 訊息與fasterPAM相同', async function() {
        //README Breaking changes(晚於1.0.118): 使用者未給kNumber時不得報kNumber
        let cases = [
            [[null], 'invalid data[0]: must be an array'],
            [[1], 'invalid data[0]: must be an array'],
            [[[1, 2], { a: 1 }], 'data is not of the same type'],
            [[[]], null],
            [[[null]], 'invalid data[0][0]: must be a valid number'],
            [[[1, 2], [1, NaN]], 'invalid data[1][1]: must be a valid number'],
            [[[1, 2], [1]], 'invalid data[1]: must have the same length as data[0]'],
            [[{}], 'data has no effective numeric column'],
            [[{ a: 'x' }, { a: 'y' }], 'data has no effective numeric column'],
        ]
        let get = async (rows, opt) => {
            try {
                await WCluster.cluster(rows, { mode: 'k-medoids', ...opt })
            }
            catch (err) {
                assert.ok(err instanceof Error)
                return err.message
            }
            return null
        }
        for (let [rows, want] of cases) {
            for (let ext of [{}, { kNumber: 1 }, { kNumber: rows.length }, { usePCA: false }]) {
                let s = await get(rows, { ...ext, useMethod: 'simple' })
                let f = await get(rows, { ...ext, useMethod: 'fasterPAM' })
                let name = `${JSON.stringify(rows)} ${JSON.stringify(ext)}`
                assert.ok(typeof s === 'string' && s.includes('data'), `${name}: ${s}`)
                assert.strictEqual(s, f, name)
                if (want !== null) {
                    assert.strictEqual(s, want, name)
                }
            }

            //明給之kNumber本身即超過列數者, 兩種方法皆先報kNumber(與資料是否有效無關)
            for (let useMethod of ['simple', 'fasterPAM']) {
                assert.strictEqual(await get(rows, { kNumber: 5, useMethod }), 'invalid opt.kNumber: must be an integer from 1 to the number of data rows')
            }
        }
    })

    it('資料有效者之訊息與先後不變: 僅1列未給kNumber仍報kNumber, 且先於降維之錯誤', async function() {
        let get = async (rows, opt) => {
            try {
                await WCluster.cluster(rows, { mode: 'k-medoids', useMethod: 'simple', ...opt })
            }
            catch (err) {
                return err.message
            }
            return null
        }
        for (let rows of [[[1, 2]], [{ a: 1, b: 2 }], [[1, 2], [3, 4]]]) {
            assert.strictEqual(await get(rows, {}), msg)
            assert.strictEqual(await get(rows, { usePCA: false }), msg)
            assert.strictEqual(await get(rows, { nCompNIPALS: 3 }), msg)
        }
        assert.strictEqual(await get([[1, 2], [3, 4], [5, 7]], { nCompNIPALS: 3 }), 'invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[2] of data')
    })

})
