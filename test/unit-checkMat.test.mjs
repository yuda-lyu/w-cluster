/* eslint-disable no-new-wrappers */
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { fileURLToPath } from 'url'
import WCluster from '../src/WCluster.mjs'
import WClusterMat from '../src/WClusterMat.mjs'
import { phiBitset } from '../src/phiBitset.mjs'
import { jaccardBitset } from '../src/jaccardBitset.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//規格來源: 跨套件規格〈輸入參數之檢測機制〉K2(必須參數非預期即拒)、K3與其例外(決定分群結果之鍵給了而無效即拒)、K4(檢測之值即使用之值、每格只讀一次)、
//K9(訊息不回顯輸入值)、N1/N2(有效數字以isenum判定);套件規則帳本 sgud/rule/rulebook.md 之 R-MAT-01(數值矩陣單一入口)、R-OPT-01(嚴格鍵: kNumber、seed、mode、usePCA、funDist):
//  - 數值矩陣(mat)於單一入口(src/WClusterCheckMat.mjs)檢測並轉值, WCluster.cluster之mat路徑與WCluster.PCA共用同一函數;
//  - 各列須為非空陣列(PCA入口另收型別陣列)且與首列等長, 各格以isenum判定、通過後以Number轉值使用(每格只讀一次);任一不符即reject, 訊息只帶位置;
//  - 三種mode、usePCA有無、funDist有無一律同一規則; usePCA為false時gmat為轉換後之數字, gltdt仍為使用端原列(同一參照), 不改寫使用端之資料;
//  - mode、usePCA、funDist為嚴格鍵(undefined、null取預設, 給了而無效即reject, 訊息依getOptReader嚴格讀取之形狀);
//  - nCompNIPALS超過資料維度之拒收訊息不回顯輸入值.
//斷言不內插使用端之值(已撤銷之Proxy等於組訊息時會拋錯), 一律以固定訊息之assert.ok或比對回傳之一般資料.


const MODES = ['k-medoids', 'k-means', 'e-means']

const MSG_CELL = (i, j) => `invalid data[${i}][${j}]: must be a valid number`
const MSG_LEN = (i) => `invalid data[${i}]: must have the same length as data[0]`

//GOOD, 兩群(前3列與後3列), 各格之值逐筆相異
const GOOD = [[1, 2], [1.1, 2.1], [1.2, 1.9], [9, 8], [9.1, 8.2], [8.9, 8.1]]

//以第3列(索引2)為異常列之變體
const withRow2 = (row) => GOOD.map((r, i) => (i === 2 ? row : r))


//msgOf, 呼叫並回傳拋出或reject之訊息(未拋錯回null)
async function msgOf(fn) {
    try {
        await fn()
        return null
    }
    catch (err) {
        return String(err && err.message)
    }
}

//grp, 各群之指標排序後再依首個指標排序(不依群之排列次序比較)
function grp(ginds) {
    return ginds.map((g) => [...g].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])
}

//numeric, 資料之數字版(oracle: 各格以Number轉值, 不經本庫)
function numeric(data) {
    return data.map((r) => Array.from(r, (v) => Number(v)))
}

function optOf(mode, usePCA) {
    return { mode, kNumber: 2, seed: 1, usePCA }
}

//allNumbers, gmat之每一格皆為number
function allNumbers(gmat) {
    return gmat.every((g) => g.every((r) => r.every((v) => typeof v === 'number')))
}


describe('R-MAT-01: 數值矩陣單一入口(WCluster.cluster之mat路徑) 54格: 3 mode x usePCA有無 x 9種資料', function() {

    //[名稱, 資料, 預期訊息(null為有效資料)]
    const CASES = [
        ['正常', GOOD, null],
        ['含\'-\'', withRow2(['-', 1.9]), MSG_CELL(2, 0)],
        ['含NaN', withRow2([NaN, 1.9]), MSG_CELL(2, 0)],
        ['含Infinity', withRow2([Infinity, 1.9]), MSG_CELL(2, 0)],
        ['含null', withRow2([null, 1.9]), MSG_CELL(2, 0)],
        ['列長不一(短)', withRow2([1.2]), MSG_LEN(2)],
        ['列長不一(長)', withRow2([1.2, 1.9, 100]), MSG_LEN(2)],
        ['全數字字串', GOOD.map((r) => r.map(String)), null],
        ['字串混數字(大小差)', [['1', 2], ['2', 2], ['10', 2], ['11', 2]], null],
    ]

    for (let mode of MODES) {
        for (let usePCA of [false, true]) {
            for (let [name, data, want] of CASES) {
                it(`${mode} usePCA=${usePCA} ${name}: ${want === null ? '有效資料得與數字版逐值相同之分群且gmat為數字' : `reject ${want}`}`, async function() {
                    let opt = optOf(mode, usePCA)
                    if (want !== null) {
                        assert.strictEqual(await msgOf(() => WCluster.cluster(data, opt)), want)
                        return
                    }
                    //oracle: 同一資料轉為數字後之結果(含「數字版亦被第三方PCA拒收」之退化資料: 字串混數字之第2欄為常數, 標準差為0)
                    let ora = null
                    let oraMsg = null
                    try {
                        ora = await WCluster.cluster(numeric(data), opt)
                    }
                    catch (err) {
                        oraMsg = String(err.message)
                    }
                    if (oraMsg !== null) {
                        assert.ok(usePCA && name === '字串混數字(大小差)', '前提: 僅usePCA為true之常數欄資料於數字版即被PCA拒收')
                        assert.strictEqual(await msgOf(() => WCluster.cluster(data, opt)), oraMsg, '字串版之拒收訊息同數字版')
                        return
                    }
                    let r = await WCluster.cluster(data, opt)
                    assert.deepStrictEqual(r.ginds, ora.ginds, 'ginds')
                    assert.deepStrictEqual(r.gmat, ora.gmat, 'gmat')
                    assert.ok(allNumbers(r.gmat), 'gmat須為數字')
                    //gltdt為使用端原列(同一參照), 不改寫使用端之資料
                    for (let g = 0; g < r.ginds.length; g++) {
                        for (let t = 0; t < r.ginds[g].length; t++) {
                            assert.ok(r.gltdt[g][t] === data[r.ginds[g][t]], 'gltdt須為使用端原列之同一參照')
                        }
                    }
                })
            }
        }
    }

    it('正常資料之絕對分群: 三種mode皆得前3列與後3列兩群', async function() {
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let r = await WCluster.cluster(GOOD, optOf(mode, usePCA))
                assert.deepStrictEqual(grp(r.ginds), [[0, 1, 2], [3, 4, 5]], `${mode} usePCA=${usePCA}`)
            }
        }
    })

    it('字串資料(第2欄非常數)之絕對分群: 三種mode、usePCA有無皆得{0,1}與{2,3}', async function() {
        let data = [['1', '2'], ['2', '3'], ['10', '20'], ['11', '19']]
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let r = await WCluster.cluster(data, optOf(mode, usePCA))
                assert.deepStrictEqual(grp(r.ginds), [[0, 1], [2, 3]], `${mode} usePCA=${usePCA}`)
                assert.ok(allNumbers(r.gmat), `${mode} usePCA=${usePCA}: gmat須為數字`)
            }
        }
    })

})


describe('R-MAT-01: 各格與各列之檢測(位置、不回顯值、轉值)', function() {

    //各種無效之格值(isenum不收者), 皆須於其位置被拒
    const BAD = [
        ['布林true', true],
        ['布林false', false],
        ['空字串', ''],
        ['純空白字串', '  '],
        ['標記字串\'NP\'', 'NP'],
        ['\'0x10\'', '0x10'],
        ['\'Infinity\'', 'Infinity'],
        ['\'1e400\'(轉換後為Infinity)', '1e400'],
        ['\'1e-400\'(下溢)', '1e-400'],
        ['undefined', undefined],
        ['BigInt', 10n],
        ['包裝物件new Number(1)', new Number(1)],
        ['物件', { a: 1 }],
        ['陣列', [1]],
        ['函數', () => 1],
    ]

    for (let mode of MODES) {
        for (let usePCA of [false, true]) {
            it(`${mode} usePCA=${usePCA}: 各種無效格值皆於其位置被拒, 訊息固定`, async function() {
                for (let [name, v] of BAD) {
                    let data = GOOD.map((r) => [...r])
                    data[4][1] = v
                    assert.strictEqual(await msgOf(() => WCluster.cluster(data, optOf(mode, usePCA))), MSG_CELL(4, 1), name)
                }
            })
        }
    }

    it('訊息只帶位置不帶輸入值(K9)', async function() {
        let secret = 'SECRET-VALUE-XYZ'
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let m = await msgOf(() => WCluster.cluster(withRow2([secret, 1.9]), optOf(mode, usePCA)))
                assert.strictEqual(m, MSG_CELL(2, 0))
                assert.ok(!m.includes('SECRET'), '訊息不得含輸入值')
            }
        }
    })

    it('列長不一以列為單位先於各格檢測(同K9之位置形狀): 首個長度不符之列即拒, 即使更早之列有無效格', async function() {
        for (let mode of MODES) {
            let data = GOOD.map((r) => [...r])
            data[1][0] = 'x'
            data[4] = [1, 2, 3]
            assert.strictEqual(await msgOf(() => WCluster.cluster(data, optOf(mode, false))), MSG_LEN(4), mode)
        }
    })

    it('有效數字字串(含頭尾空白、科學記號、正負號)皆轉為數字使用, 與數字版逐值相同', async function() {
        let strs = [[' 1 ', '2e0'], ['+1.1', '2.1'], ['1.2', '.19e1'], ['9', '8'], ['9.1', '8.2'], ['8.9', '8.1']]
        let nums = [[1, 2], [1.1, 2.1], [1.2, 1.9], [9, 8], [9.1, 8.2], [8.9, 8.1]]
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let a = await WCluster.cluster(strs, optOf(mode, usePCA))
                let b = await WCluster.cluster(nums, optOf(mode, usePCA))
                assert.deepStrictEqual(a.ginds, b.ginds, `${mode} usePCA=${usePCA}`)
                assert.deepStrictEqual(a.gmat, b.gmat, `${mode} usePCA=${usePCA}`)
            }
        }
    })

    it('負值與大小差異大之數字不被改動: gmat(usePCA為false)逐值等於輸入, -0維持-0', async function() {
        let data = [[-5e6, 0.001], [-4.9e6, -0.002], [-0, 0.003], [7e8, 9e-5], [7.1e8, -9e-5], [6.9e8, 1e-4]]
        for (let mode of MODES) {
            let r = await WCluster.cluster(data, { mode, kNumber: 2, seed: 1, usePCA: false })
            let flat = []
            for (let g = 0; g < r.ginds.length; g++) {
                for (let t = 0; t < r.ginds[g].length; t++) {
                    flat[r.ginds[g][t]] = r.gmat[g][t]
                }
            }
            assert.strictEqual(flat.length, data.length, mode)
            for (let i = 0; i < data.length; i++) {
                for (let j = 0; j < data[i].length; j++) {
                    assert.ok(Object.is(flat[i][j], data[i][j]), `${mode} gmat[${i}][${j}]須與輸入同值(含-0)`)
                }
            }
        }
    })

    it('不改寫使用端之資料: 凍結之資料可用, 呼叫後各格仍為原值(數字字串仍為字串)', async function() {
        let data = GOOD.map((r) => Object.freeze(r.map(String)))
        Object.freeze(data)
        let before = JSON.stringify(data)
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                await WCluster.cluster(data, optOf(mode, usePCA))
            }
        }
        assert.strictEqual(JSON.stringify(data), before)
        assert.ok(data.every((r) => r.every((v) => typeof v === 'string')))
    })

    it('K4: 每格只讀一次且使用檢測時之值(列為Proxy, 首次讀回有效數字字串、其後再讀即回無效值)', async function() {
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let reads = []
                let rows = GOOD.map((r, i) => {
                    let cnt = r.map(() => 0)
                    reads.push(cnt)
                    return new Proxy([...r], {
                        get(target, key, recv) {
                            if (typeof key === 'string' && /^\d+$/.test(key)) {
                                let j = Number(key)
                                cnt[j] += 1
                                return cnt[j] === 1 ? String(target[j]) : 'x'
                            }
                            return Reflect.get(target, key, recv)
                        }
                    })
                })
                let r = await WCluster.cluster(rows, optOf(mode, usePCA))
                let ora = await WCluster.cluster(GOOD, optOf(mode, usePCA))
                assert.deepStrictEqual(r.ginds, ora.ginds, `${mode} usePCA=${usePCA}`)
                assert.deepStrictEqual(r.gmat, ora.gmat, `${mode} usePCA=${usePCA}`)
                assert.ok(reads.every((c) => c.every((x) => x === 1)), `${mode} usePCA=${usePCA}: 每格只讀一次`)
            }
        }
    })

    it('K4: 每列只讀一次且使用檢測時之列(WCluster.PCA入口; 列以存取器取得, 首次讀回有效數字字串列、其後再讀即回無效列)', async function() {
        let reads = GOOD.map(() => 0)
        let data = new Array(GOOD.length)
        GOOD.forEach((r, i) => {
            Object.defineProperty(data, i, {
                configurable: true,
                enumerable: true,
                get() {
                    reads[i] += 1
                    return reads[i] === 1 ? r.map(String) : ['x', 'y']
                },
            })
        })
        let r = await WCluster.PCA(data, { nCompNIPALS: 2 })
        let ora = await WCluster.PCA(GOOD, { nCompNIPALS: 2 })
        assert.deepStrictEqual(r, ora)
        assert.ok(reads.every((x) => x === 1), '每列只讀一次')
    })

    //mkRow, 列為Proxy: length以len回報, 其餘照常(含首格為NaN之真值: 長度未通過檢測時, 該格不得未經檢測即進入運算)
    const mkRow = (cells, len) => new Proxy([...cells], {
        get(target, key, recv) {
            return key === 'length' ? len : Reflect.get(target, key, recv)
        },
    })

    //BAD_LENS, 非合法陣列長度之length值(字串、小數、負數、NaN、Infinity、超過2^32-1、null、undefined、布林、物件)
    const BAD_LENS = ['0', '2', '1.5', 2.5, -1, NaN, Infinity, 4294967296, null, undefined, true, {}]

    it('K4: 各列之length須為合法之陣列長度(Proxy回報字串、小數、負數、NaN、Infinity等即拒, 三mode x usePCA與PCA入口一致; 外審: 字串長度曾使未經檢測之格值進入分群)', async function() {
        for (let len of BAD_LENS) {
            let tag = `length=${typeof len === 'object' && len ? '{}' : String(len)}`
            for (let [at, msg] of [[0, 'invalid data[0]: must be an array'], [2, 'invalid data[2]: must be an array']]) {
                let data = [[1, 2], [3, 4], [5, 6]]
                data[at] = mkRow([NaN, 2], len)
                assert.strictEqual(await msgOf(() => WCluster.PCA(data, { nCompNIPALS: 1 })), msg, `PCA ${tag} 第${at}列`)
                for (let mode of MODES) {
                    for (let usePCA of [false, true]) {
                        assert.strictEqual(await msgOf(() => WCluster.cluster(data, { mode, kNumber: 1, seed: 1, usePCA })), msg, `${mode} usePCA=${usePCA} ${tag} 第${at}列`)
                    }
                }
            }
        }
    })

    it('K4: 外層data之length須為合法之陣列長度(PCA入口; Proxy回報字串、小數、負數、NaN、Infinity等即拒)', async function() {
        for (let len of BAD_LENS) {
            let tag = `length=${typeof len === 'object' && len ? '{}' : String(len)}`
            let data = new Proxy([[1, 2], [3, 4], [5, 6]], {
                get(target, key, recv) {
                    return key === 'length' ? len : Reflect.get(target, key, recv)
                },
            })
            assert.strictEqual(await msgOf(() => WCluster.PCA(data, { nCompNIPALS: 1 })), 'data is not eff. array', tag)
        }
    })

    it('K4: length恰為2^32-1(合法之最大陣列長度)時收為長度而往後檢測(列: 第3格拒; 外層: 第3列拒); 2^32起即拒(邊界兩側; mutcheck M006、M018之補案)', async function() {
        //mkGuard, Proxy: length以len回報; 讀取(get)或探測(has, 如map/forEach/in走訪缺項時只走has而不走get)索引(數字鍵)合計超過maxReads次即拋(防呆: 實作若誤走訪2^32-1個索引, 以明確之失敗取代數十億次迴圈與記憶體耗盡而使整個測試程序中止; 正確之實作至多讀3個索引)
        let mkGuard = (cells, len, maxReads) => {
            let reads = 0
            let count = (key) => {
                if (typeof key === 'string' && /^\d+$/.test(key)) {
                    reads += 1
                    if (reads > maxReads) {
                        throw new Error(`runaway: more than ${maxReads} index reads`)
                    }
                }
            }
            return new Proxy([...cells], {
                get(target, key, recv) {
                    if (key === 'length') {
                        return len
                    }
                    count(key)
                    return Reflect.get(target, key, recv)
                },
                has(target, key) {
                    count(key)
                    return Reflect.has(target, key)
                },
            })
        }

        //列: 2^32-1通過列形狀之檢測(不誤拒), 走到格值檢測而於第3格(j=2, 為undefined)拒; 2^32則於列形狀即拒(BAD_LENS已含, 此處再明列一對)
        let r = mkGuard([1, 2], 4294967295, 50)
        assert.strictEqual(await msgOf(() => WCluster.PCA([r, r], { nCompNIPALS: 1 })), 'invalid data[0][2]: must be a valid number')
        let r2 = mkGuard([1, 2], 4294967296, 50)
        assert.strictEqual(await msgOf(() => WCluster.PCA([r2, r2], { nCompNIPALS: 1 })), 'invalid data[0]: must be an array')

        //外層: 2^32-1通過外層長度之檢測, 走到列形狀之檢測而於第3列(i=2, 為undefined)拒; 2^32則為 data is not eff. array
        let mkOuter = (len) => mkGuard([[1, 2], [3, 4]], len, 50)
        assert.strictEqual(await msgOf(() => WCluster.PCA(mkOuter(4294967295), { nCompNIPALS: 1 })), 'invalid data[2]: must be an array')
        assert.strictEqual(await msgOf(() => WCluster.PCA(mkOuter(4294967296), { nCompNIPALS: 1 })), 'data is not eff. array')
    })

    it('K4: 外層data之length於判型(isearr)之後才變為0時, checkMat自己取得之長度亦須檢測(以空運行得知length之讀取次數, 最後一次(checkMat所取)回0)', async function() {
        let mk = (zeroAt) => {
            let c = 0
            let p = new Proxy([[1, 2], [3, 4], [5, 6]], {
                get(target, key, recv) {
                    if (key === 'length') {
                        c += 1
                        return c === zeroAt ? 0 : 3
                    }
                    return Reflect.get(target, key, recv)
                },
            })
            return { p, reads: () => c }
        }
        let a = mk(0)
        await WCluster.PCA(a.p, { nCompNIPALS: 1 })
        let last = a.reads()
        assert.ok(last >= 2, 'isearr與checkMat各至少讀一次')
        let b = mk(last)
        assert.strictEqual(await msgOf(() => WCluster.PCA(b.p, { nCompNIPALS: 1 })), 'data is not eff. array')
    })

    it('K4: 各列之length只讀一次(PCA入口; 讀得之值即配置與走訪所用之值)', async function() {
        let reads = GOOD.map(() => 0)
        let rows = GOOD.map((r, i) => new Proxy([...r], {
            get(target, key, recv) {
                if (key === 'length') {
                    reads[i] += 1
                }
                return Reflect.get(target, key, recv)
            },
        }))
        let r = await WCluster.PCA(rows, { nCompNIPALS: 2 })
        assert.deepStrictEqual(r, await WCluster.PCA(GOOD, { nCompNIPALS: 2 }))
        assert.deepStrictEqual(reads, GOOD.map(() => 1), '每列length只讀一次')
    })

})


describe('R-MAT-01: 合法用法不因嚴格而被拒(單列、單欄、全同值、打包位元列)', function() {

    it('單列資料(kNumber為1), usePCA為false: 三種mode得[[0]]', async function() {
        for (let mode of MODES) {
            let r = await WCluster.cluster([[1, 2, 3]], { mode, kNumber: 1, seed: 1, usePCA: false })
            assert.deepStrictEqual(r.ginds, [[0]], mode)
            assert.deepStrictEqual(r.gmat, [[[1, 2, 3]]], mode)
        }
    })

    it('單欄資料, usePCA為false: 結果與改前相同(固定值)', async function() {
        let data = [[1], [2], [3], [10], [11]]
        let want = { 'k-medoids': [[3, 4], [0, 1, 2]], 'k-means': [[3, 4], [0, 1, 2]], 'e-means': [[0, 1, 2], [3, 4]] }
        for (let mode of MODES) {
            let r = await WCluster.cluster(data, { mode, kNumber: 2, seed: 1, usePCA: false })
            assert.deepStrictEqual(r.ginds, want[mode], mode)
            assert.ok(allNumbers(r.gmat), mode)
        }
    })

    it('單欄之數字字串資料(列長1): 轉值後與數字版同, gmat為數字', async function() {
        let data = [[1], [2], [3], [10], [11]]
        for (let mode of MODES) {
            let a = await WCluster.cluster(data.map((r) => r.map(String)), { mode, kNumber: 2, seed: 1, usePCA: false })
            let b = await WCluster.cluster(data, { mode, kNumber: 2, seed: 1, usePCA: false })
            assert.deepStrictEqual(a.ginds, b.ginds, mode)
            assert.deepStrictEqual(a.gmat, b.gmat, mode)
            assert.ok(allNumbers(a.gmat), mode)
        }
    })

    it('全同值資料, usePCA為false: 結果與改前相同(固定值)', async function() {
        let data = [[1, 1], [1, 1], [1, 1], [1, 1]]
        let want = { 'k-medoids': [[0, 2, 3], [1]], 'k-means': [[0, 1, 2, 3]], 'e-means': [[0, 1, 2, 3]] }
        for (let mode of MODES) {
            let r = await WCluster.cluster(data, { mode, kNumber: 2, seed: 1, usePCA: false })
            assert.deepStrictEqual(r.ginds, want[mode], mode)
        }
    })

    //打包位元列: 12列x40位, 第12列前32位全為1(第0個word為-1, 負整數), 各列之各格皆為有限整數
    function bitRows() {
        let rows = []
        for (let i = 0; i < 12; i++) {
            let g = i % 3
            let row = Array.from({ length: 40 }, (_, j) => (g === 0 ? j % 2 === 0 : (g === 1 ? j % 3 === 0 : j % 5 < 2)) ? 1 : 0)
            row[(i * 7) % 40] ^= 1
            rows.push(row)
        }
        for (let j = 0; j < 32; j++) {
            rows[11][j] = 1
        }
        return rows
    }

    it('phiBitset、jaccardBitset打包後之列(有限整數之一般陣列, 含負整數word)經cluster(k-medoids, usePCA為false, 兩種後端)之結果不變, funDist收到之列為數字之一般陣列', async function() {
        let rows = bitRows()
        let pk = phiBitset(rows)
        let jk = jaccardBitset(rows)
        assert.ok(pk.data[11][0] === -1 && jk.data[11][0] === -1, '前提: 第12列之第0個word為負整數')
        //期望之分群為改前之結果(固定值; 有效資料之結果不得改變)
        let want = {
            phi: [[0, 3, 6, 9], [1, 4, 7, 10], [2, 5, 8, 11]],
            jaccard: [[0, 3, 6, 9], [1, 4, 7, 10], [2, 5, 8, 11]],
        }
        for (let [name, pack] of [['phi', pk], ['jaccard', jk]]) {
            for (let useMethod of ['fasterPAM', 'simple']) {
                let seen = []
                let funDist = (a, b) => {
                    seen.push(a, b)
                    return pack.funDist(a, b)
                }
                let r = await WCluster.cluster(pack.data, { mode: 'k-medoids', kNumber: 3, usePCA: false, funDist, useMethod })
                assert.deepStrictEqual(grp(r.ginds), want[name], `${name} ${useMethod}`)
                assert.ok(seen.length > 0 && seen.every((t) => Array.isArray(t) && t.every((v) => Number.isInteger(v))), `${name} ${useMethod}: funDist收到之列為整數之一般陣列`)
                assert.deepStrictEqual(r.gmat.flat(), r.ginds.flat().map((ind) => pack.data[ind]), `${name} ${useMethod}: gmat逐值等於打包列`)
                assert.ok(r.gltdt.flat().every((t, k) => t === pack.data[r.ginds.flat()[k]]), `${name} ${useMethod}: gltdt為使用端原列(同一參照)`)
            }
        }
    })

    it('列長為0之打包結果(各列皆空陣列)之現行行為維持: reject data is not of the same type', async function() {
        let pz = phiBitset([[], [], []])
        let jz = jaccardBitset([[], [], []])
        assert.deepStrictEqual(pz.data, [[], [], []])
        for (let pack of [pz, jz]) {
            assert.strictEqual(await msgOf(() => WCluster.cluster(pack.data, { mode: 'k-medoids', kNumber: 2, usePCA: false, funDist: pack.funDist })), 'data is not of the same type')
        }
    })

    it('列為型別陣列: cluster現況即不收(data is not of the same type), 維持不擴充(範圍外)', async function() {
        let f64 = GOOD.map((r) => Float64Array.from(r))
        for (let mode of MODES) {
            assert.strictEqual(await msgOf(() => WCluster.cluster(f64, optOf(mode, false))), 'data is not of the same type', mode)
        }
    })

})


describe('R-MAT-01: WCluster.PCA 之入口(與cluster共用同一檢測)', function() {

    const BADPCA = [
        ['含\'-\'', withRow2(['-', 1.9]), MSG_CELL(2, 0)],
        ['含NaN', withRow2([NaN, 1.9]), MSG_CELL(2, 0)],
        ['含Infinity', withRow2([Infinity, 1.9]), MSG_CELL(2, 0)],
        ['含null', withRow2([null, 1.9]), MSG_CELL(2, 0)],
        ['列長不一(短)', withRow2([1.2]), MSG_LEN(2)],
        ['列長不一(長)', withRow2([1.2, 1.9, 100]), MSG_LEN(2)],
    ]

    for (let [name, data, want] of BADPCA) {
        it(`PCA ${name}: reject ${want}(與cluster之訊息同一形狀)`, async function() {
            assert.strictEqual(await msgOf(() => WCluster.PCA(data, { nCompNIPALS: 2 })), want)
            assert.strictEqual(await msgOf(() => WCluster.cluster(data, { usePCA: true, kNumber: 2 })), want)
        })
    }

    it('PCA: 數字字串轉值後與數字版逐值相同; 有效數字之輸出與改前相同', async function() {
        let nums = [[40, 50, 60], [50, 70, 60], [80, 70, 90], [50, 60, 80]]
        let strs = nums.map((r) => r.map((v) => ` ${v} `))
        let a = await WCluster.PCA(nums, { nCompNIPALS: 2 })
        let b = await WCluster.PCA(strs, { nCompNIPALS: 2 })
        assert.deepStrictEqual(b, a)
        //JSDoc範例之輸出(改前即如此)
        assert.deepStrictEqual(a[0], [-1.704002697669786, 0.43087564048799354])
    })

    it('PCA: 列為型別陣列現況即可用, 維持可用且結果與一般陣列逐值相同(含混合列)', async function() {
        let nums = [[40, 50, 60], [50, 70, 60], [80, 70, 90], [50, 60, 80]]
        let want = await WCluster.PCA(nums, { nCompNIPALS: 2 })
        for (let T of [Float64Array, Float32Array, Int32Array, Uint8Array]) {
            assert.deepStrictEqual(await WCluster.PCA(nums.map((r) => T.from(r)), { nCompNIPALS: 2 }), want, T.name)
        }
        assert.deepStrictEqual(await WCluster.PCA([Float64Array.from(nums[0]), nums[1], Float64Array.from(nums[2]), nums[3]], { nCompNIPALS: 2 }), want, '混合')
    })

    it('PCA: 列之形狀不符之訊息(固定, 只帶位置)', async function() {
        assert.strictEqual(await msgOf(() => WCluster.PCA([[], []])), 'invalid data[0]: must be a non-empty array')
        assert.strictEqual(await msgOf(() => WCluster.PCA([[1, 2], 'abc'])), 'invalid data[1]: must be an array')
        assert.strictEqual(await msgOf(() => WCluster.PCA([{ a: 1, b: 2 }, { a: 2, b: 3 }])), 'invalid data[0]: must be an array')
        assert.strictEqual(await msgOf(() => WCluster.PCA([[1, 2], [3, 4], 5])), 'invalid data[2]: must be an array')
    })

    it('PCA: 非有效陣列維持 data is not eff. array(既有訊息)', async function() {
        for (let v of [[], [[]], {}, null, undefined, 123, 'abc', Float64Array.from([1, 2, 3])]) {
            assert.strictEqual(await msgOf(() => WCluster.PCA(v)), 'data is not eff. array')
        }
    })

})


describe('R-OPT-01: mode、usePCA、funDist為嚴格鍵(決定分群所依之資料與算法, K3例外)', function() {

    let logs = []
    let funLog = (msg) => {
        logs.push(msg)
    }
    beforeEach(function() {
        getOptReader.resetWarned()
        logs = []
    })

    const MSG_MODE = `invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'`
    const MSG_PCA = 'invalid opt.usePCA: must be a boolean'
    const MSG_FUN = 'invalid opt.funDist: must be a function'

    //[鍵, 預期訊息, 無效值之清單]
    const STRICT = [
        ['mode', MSG_MODE, ['kmeans', 'k-mean', 'K-Means', ' k-means', 'k-means ', 'zzz', '', 5, 0, true, false, NaN, [], ['k-means'], {}, new String('k-means'), () => 1]],
        ['usePCA', MSG_PCA, ['n', 'y', 'false', 'true', 'FALSE', '', 0, 1, NaN, [], [false], {}, new Boolean(false), () => 1]],
        ['funDist', MSG_FUN, ['x', '', 5, 0, true, false, NaN, [], {}, new String('f')]],
    ]

    for (let [key, msg, vals] of STRICT) {
        it(`${key}: 給了而無效即reject(任何mode、debug為true亦不警告), 訊息固定不含輸入值`, async function() {
            //給了無效值之鍵與其他mode無關(mode本身為無效值者不再逐mode重複)
            for (let mode of (key === 'mode' ? ['k-medoids'] : MODES)) {
                for (let v of vals) {
                    let opt = { mode, kNumber: 2, seed: 1, usePCA: false, [key]: v, debug: true, funLog }
                    let m = await msgOf(() => WCluster.cluster(GOOD, opt))
                    assert.strictEqual(m, msg, `${key} ${String(typeof v)}`)
                }
            }
            assert.strictEqual(logs.length, 0, '嚴格鍵直接拒收, 不警告')
        })

        it(`${key}: undefined、null視為未給(結果同不給該鍵); 有效值照常生效`, async function() {
            let base = { kNumber: 2, seed: 1 }
            if (key !== 'usePCA') {
                base.usePCA = false
            }
            let def = await WCluster.cluster(GOOD, base)
            for (let v of [undefined, null]) {
                assert.deepStrictEqual(await WCluster.cluster(GOOD, { ...base, [key]: v }), def, `${key}=${v}`)
            }
        })

        it(`${key}: 讀取拋錯(存取器拋錯)亦reject, 訊息固定不含存取器之訊息`, async function() {
            let t = { kNumber: 2, seed: 1, usePCA: false }
            Object.defineProperty(t, key, {
                enumerable: true,
                get() {
                    throw new Error('SECRET-GETTER')
                }
            })
            let m = await msgOf(() => WCluster.cluster(GOOD, t))
            assert.strictEqual(m, msg)
        })
    }

    it('mode拼錯(如\'kmeans\')不再靜默改用k-medoids而被拒(使用端以為跑k-means而實跑k-medoids)', async function() {
        assert.strictEqual(await msgOf(() => WCluster.cluster(GOOD, { mode: 'kmeans', kNumber: 2, seed: 1, usePCA: false })), MSG_MODE)
        assert.strictEqual(await msgOf(() => WCluster.cluster(GOOD, { mode: 'kmeans' })), MSG_MODE)
    })

    it('有效值: mode三種、usePCA兩種、funDist函數皆照常生效(結果與不給funDist之歐氏距離相同之funDist得相同結果)', async function() {
        let euclid = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) * (v - b[i]), 0))
        let base = await WCluster.cluster(GOOD, { mode: 'k-medoids', kNumber: 2, usePCA: false })
        let withFun = await WCluster.cluster(GOOD, { mode: 'k-medoids', kNumber: 2, usePCA: false, funDist: euclid })
        assert.deepStrictEqual(withFun.ginds, base.ginds)
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let r = await WCluster.cluster(GOOD, optOf(mode, usePCA))
                assert.deepStrictEqual(grp(r.ginds), [[0, 1, 2], [3, 4, 5]], `${mode} usePCA=${usePCA}`)
            }
        }
    })

    it('一般執行參數(nCompNIPALS、useMethod)維持K3: 給了而無效取預設, opt.debug為true時警告; 嚴格鍵不在其列', async function() {
        let def = await WCluster.cluster(GOOD, { kNumber: 2, usePCA: false })
        let r = await WCluster.cluster(GOOD, { kNumber: 2, usePCA: false, nCompNIPALS: 'SECRET1', useMethod: 'SECRET2', debug: true, funLog })
        assert.deepStrictEqual(r, def)
        assert.deepStrictEqual(logs, [
            '[w-cluster cluster] invalid opt.nCompNIPALS: must be a positive integer, using default 2',
            `[w-cluster cluster] invalid opt.useMethod: must be one of 'fasterPAM', 'simple', using default 'fasterPAM'`,
        ])
    })

    it('非一般物件之opt仍整份拒收(V4丙; mode為首個讀取之嚴格鍵)', async function() {
        for (let o of [[], () => 1, new Date(0), 'abc', 5]) {
            assert.strictEqual(await msgOf(() => WCluster.cluster(GOOD, o)), 'invalid opt: must be a readable object')
        }
    })

})


describe('K9: nCompNIPALS超過資料維度之拒收訊息為固定詞彙(可帶資料之維度, 不帶使用端給的N)', function() {

    const MAT = [[40, 50, 60], [50, 70, 60], [80, 70, 90], [50, 60, 80]]
    const MSG = 'invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[3] of data'

    it('PCA與cluster(usePCA為true)兩入口: 有效整數(數字、數字字串)超過維度即拒, 訊息同一固定詞彙', async function() {
        for (let v of [4, 99, 123456789, '4', ' 7 ']) {
            let a = await msgOf(() => WCluster.PCA(MAT, { nCompNIPALS: v }))
            let b = await msgOf(() => WCluster.cluster(MAT, { mode: 'k-means', kNumber: 2, seed: 1, nCompNIPALS: v }))
            assert.strictEqual(a, MSG, `PCA ${v}`)
            assert.strictEqual(b, MSG, `cluster ${v}`)
            assert.ok(!a.includes(String(v).trim()) && !b.includes(String(v).trim()), `訊息不得含輸入值${v}`)
        }
    })

    it('剛好等於維度不拒; 預設2於單欄資料(維度1)拒收時亦不含數字N', async function() {
        assert.strictEqual((await WCluster.PCA(MAT, { nCompNIPALS: 3 }))[0].length, 3)
        let m = await msgOf(() => WCluster.PCA([[1], [2], [3]]))
        assert.strictEqual(m, 'invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[1] of data')
    })

    it('單列資料(只有data[0]): 維度取自首列, 超過即拒且訊息只帶維度', async function() {
        let m = await msgOf(() => WCluster.PCA([[1, 2]], { nCompNIPALS: 3 }))
        assert.strictEqual(m, 'invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[2] of data')
    })

})


describe('R-OPT-01: WClusterMat為內部分派層, mode已由WClusterCore嚴格檢測, 不再白名單後改用k-medoids', function() {

    it('mode不屬三種(拼錯、未給)者拒收, 不靜默跑k-medoids; 三種mode照常分派', async function() {
        for (let o of [{ mode: 'kmeans' }, { mode: 'K-MEANS' }, {}, { mode: null }]) {
            assert.strictEqual(await msgOf(() => WClusterMat([[1], [2], [3], [10]], { kNumber: 2, ...o })), 'invalid mode', JSON.stringify(o))
        }
        for (let mode of MODES) {
            let g = await WClusterMat([[1], [2], [3], [10], [11]], { mode, kNumber: 2, seed: 1 })
            assert.strictEqual(g.length, 2, mode)
            assert.strictEqual(g.flat().length, 5, mode)
        }
    })

})


describe('裁示3: phiBitset以wsemi isArrOrTypedArr判定列(取代自寫之isArrLike)', function() {

    it('真實跨realm(vm另建之context)之陣列與型別陣列: phiBitset、WCluster.PCA皆收; 跨realm之DataView仍拒(外審: 原案名稱寫跨realm而未建第二個realm)', async function() {
        let ctx = vm.createContext({})
        let X = (code) => vm.runInContext(code, ctx)
        let a = X('[1, 0, 1]')
        assert.ok(Array.isArray(a) && !(a instanceof Array), '確為另一realm之陣列')
        assert.ok(!(X('new Uint8Array(1)') instanceof Uint8Array), '確為另一realm之型別陣列')
        assert.strictEqual(phiBitset([a, X('[0, 1, 1]')]).nBits, 3)
        assert.strictEqual(phiBitset([X('new Uint8Array([1, 0, 1])'), X('new Int32Array([0, 1, 1])')]).nBits, 3)
        assert.throws(() => phiBitset([X('new DataView(new ArrayBuffer(2))')]), { message: 'invalid rows[0]: must be an array' })
        assert.throws(() => phiBitset([X('({ length: 2, 0: 1, 1: 0 })')]), { message: 'invalid rows[0]: must be an array' })

        //WCluster.PCA: 外層與各列皆為另一realm之陣列, 或各列為另一realm之型別陣列; 結果同本realm之數字陣列
        let want = await WCluster.PCA(GOOD, { nCompNIPALS: 2 })
        let rowsX = X(JSON.stringify(GOOD))
        assert.ok(!(rowsX instanceof Array) && !(rowsX[0] instanceof Array), '外層與列皆為另一realm之陣列')
        assert.deepStrictEqual(await WCluster.PCA(rowsX, { nCompNIPALS: 2 }), want)
        let typedX = GOOD.map((r) => X(`new Float64Array(${JSON.stringify(r)})`))
        assert.deepStrictEqual(await WCluster.PCA(typedX, { nCompNIPALS: 2 }), want)

        //cluster之mat路徑: 另一realm之陣列列(型別陣列列於cluster依Core之型別判定拒收, 見R-MAT-01規則5)
        let a1 = await WCluster.cluster(rowsX, { mode: 'k-means', kNumber: 2, seed: 1, usePCA: false })
        let a2 = await WCluster.cluster(GOOD, { mode: 'k-means', kNumber: 2, seed: 1, usePCA: false })
        assert.deepStrictEqual(a1.ginds, a2.ginds)
        assert.deepStrictEqual(a1.gmat, a2.gmat)
    })

    it('收陣列、各型別陣列(含Buffer)、拒DataView與類陣列物件等, 訊息固定', function() {
        let ok = [[1, 0, 1], Uint8Array.from([1, 0, 1]), Int8Array.from([1, 0, 1]), Int32Array.from([1, 0, 1]), Float64Array.from([1, 0, 1]), Buffer.from([1, 0, 1])]
        for (let v of ok) {
            assert.strictEqual(phiBitset([v, v]).nBits, 3)
        }
        let bad = [new DataView(new ArrayBuffer(2)), new ArrayBuffer(2), { length: 2, 0: 1, 1: 0 }, 'ab', 5, null, undefined, {}, new Set([1])]
        for (let v of bad) {
            assert.throws(() => phiBitset([v]), { message: 'invalid rows[0]: must be an array' })
        }
        //已撤銷之Proxy: 改前Array.isArray拋原生TypeError, 現為固定訊息
        let p = Proxy.revocable([], {})
        p.revoke()
        assert.throws(() => phiBitset([p.proxy]), { message: 'invalid rows[0]: must be an array' })
    })

    it('原始碼不再自寫isArrLike, 改匯入wsemi isArrOrTypedArr', function() {
        let src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'phiBitset.mjs'), 'utf8')
        assert.ok(!/\bisArrLike\b/.test(src.replace(/\/\/.*$/gm, '')), '不得有isArrLike(註解除外)')
        assert.ok(/import isArrOrTypedArr from 'wsemi\/src\/isArrOrTypedArr\.mjs'/.test(src))
    })

})


describe('R-MAT-01: 單一入口之接線守門(原始碼之識別字掃描, 附盲點自測)', function() {

    //stripCode, 去除註解並將字串與樣板字串之內容置空(保留引號), 供識別字比對; 逐行切分一律 /\r?\n/ 之語意由單一狀態機處理(CRLF不影響)
    //已知盲點(依 skill role-coder-for-test §11 第1點之替代條件, 無直接相依之JS解析器): 樣板字串內之 ${} 運算式視為字串內容(不掃描);
    //以別名匯入再以別名呼叫者, 其呼叫不含本識別字(以各檔之出現次數釘住, 別名之匯入行會使次數改變)
    function stripCode(s) {
        let out = ''
        let i = 0
        while (i < s.length) {
            let c = s[i]
            let d = s[i + 1]
            if (c === '/' && d === '/') {
                while (i < s.length && s[i] !== '\n') {
                    i++
                }
            }
            else if (c === '/' && d === '*') {
                i += 2
                while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) {
                    i++
                }
                i += 2
            }
            else if (c === '\'' || c === '"' || c === '`') {
                out += c
                i++
                while (i < s.length && s[i] !== c) {
                    i += s[i] === '\\' ? 2 : 1
                }
                out += c
                i++
            }
            else {
                out += c
                i++
            }
        }
        return out
    }
    function countId(s, id) {
        let m = stripCode(s).match(new RegExp(`\\b${id}\\b`, 'g'))
        return m ? m.length : 0
    }

    it('掃描器自測: 程式碼計入; 行註解、區塊註解、字串內之識別字不計; 字串內之//不吞掉其後之呼叫; CRLF', function() {
        assert.strictEqual(countId('let m = checkMat(d)', 'checkMat'), 1)
        assert.strictEqual(countId('// checkMat(d)\nlet a = 1', 'checkMat'), 0)
        assert.strictEqual(countId('/* checkMat */ let a = 1', 'checkMat'), 0)
        assert.strictEqual(countId('let s = "checkMat"', 'checkMat'), 0)
        assert.strictEqual(countId('let u = \'http://x\'; checkMat(d)', 'checkMat'), 1)
        assert.strictEqual(countId('let a = 1 // c\r\nlet m = checkMat(d)\r\n', 'checkMat'), 1)
        assert.strictEqual(countId('import checkMat from \'./x.mjs\'\r\nexport default checkMat\r\n', 'checkMat'), 2)
        assert.strictEqual(countId('let checkMatX = 1', 'checkMat'), 0, '識別字須整字比對')
    })

    it('checkMat只有一份定義(WClusterCheckMat.mjs), 只由WClusterCore(mat路徑)與WCluster(PCA路徑)各匯入並呼叫一次; 其餘src檔皆不出現', function() {
        let dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
        let files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()
        assert.ok(files.length >= 12, `掃描檔數: ${files.length}`)
        let got = {}
        for (let f of files) {
            let n = countId(fs.readFileSync(path.join(dir, f), 'utf8'), 'checkMat')
            if (n > 0) {
                got[f] = n
            }
        }
        //WClusterCheckMat.mjs: function宣告1 + export default 1; Core與WCluster: import 1 + 呼叫 1
        assert.deepStrictEqual(got, { 'WCluster.mjs': 2, 'WClusterCheckMat.mjs': 2, 'WClusterCore.mjs': 2 })
        //以isenum判定各格者: 單一入口(WClusterCheckMat)不得缺, 且Core(mat路徑)與WCluster(PCA路徑)自身不得再自寫格判定
        let has = (f, re) => re.test(stripCode(fs.readFileSync(path.join(dir, f), 'utf8')))
        assert.ok(has('WClusterCheckMat.mjs', /\bisenum\(/))
        assert.ok(!has('WCluster.mjs', /\bisenum\(/))
        assert.ok(!has('WPCAMat.mjs', /\bisenum\(/), 'WPCAMat只收已檢測之矩陣')
    })

})
