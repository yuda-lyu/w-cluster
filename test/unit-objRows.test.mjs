/* eslint-disable no-new-wrappers */
import assert from 'assert'
import WCluster from '../src/WCluster.mjs'


//規格來源: 跨套件規格〈輸入參數之檢測機制〉§2 K4(檢測之值即使用之值)、K5(布林與數字不互轉)、§3.1(數字字串之格式)、§3.2 N1/N2(有效數字)、K9(訊息不回顯輸入值);
//套件規則帳本 sgud/rule/rulebook.md 之 R-OBJ-01(物件陣列之有效欄位與取值):
//  - 有效欄位 = 每一列皆有該欄(自有可列舉字串鍵, 'length'視為一般欄名)且其值皆為有效數字(isenum: 有限數字或十進位數字字串), 與該列為第幾列無關;
//  - 檢測通過之值以Number轉值使用(數字字串轉為數字, 有限數字原值不變), 每格只讀一次;
//  - 各列欄集合不一致時只取各列皆有之數值欄, 值依同一欄序取出(不錯位); 無任何有效欄位拒收;
//  - 三種mode(k-medoids、k-means、e-means)、usePCA之真假, 行為一致.
//各測試資料之各欄值皆逐筆相異(依列號)

const MODES = ['k-medoids', 'k-means', 'e-means']
const NO_EFF = 'data has no effective numeric column'


//vals, n列3欄之數值, 群g = i % 3, 各欄值由群偏移與依列號而變之小量組成(逐筆相異, 3群明顯分離)
function genVals(n) {
    let r = []
    for (let i = 0; i < n; i++) {
        r.push([
            0.5 + (i % 3) * 10 + (i % 7) * 0.021 + i * 0.013,
            -1.5 + (i % 3) * -7 + (i % 5) * 0.017 + i * 0.029,
            2.5 + (i % 3) * 4 + (i % 11) * 0.013 + i * 0.037,
        ])
    }
    return r
}


//toRows, 數值陣列轉物件陣列(keys為欄名)
function toRows(vals, keys, fv) {
    return vals.map((v, i) => {
        let o = {}
        keys.forEach((k, j) => {
            o[k] = fv ? fv(v[j], i, j) : v[j]
        })
        return o
    })
}


//cl, 固定seed之分群, 回傳純資料結果(不含原始物件)
async function cl(data, mode, usePCA, nComp = 2) {
    let r = await WCluster.cluster(data, { mode, kNumber: 3, seed: 1, usePCA, nCompNIPALS: nComp })
    return { keys: r.keys, ginds: r.ginds, gmat: r.gmat }
}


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


//partOf, 各群之群成員之 i%3 皆相同且3群互異(分群結果與真實群g=i%3一致)
function isTruth(ginds) {
    let gs = ginds.map((inds) => new Set(inds.map((i) => i % 3)))
    return gs.length === 3 && gs.every((s) => s.size === 1) && new Set(gs.map((s) => [...s][0])).size === 3
}


describe('物件陣列之有效欄位與取值(R-OBJ-01)', function() {

    this.timeout(60000)

    let vals = genVals(12)

    it('合成資料有鑑別力: 12列x3欄逐筆相異, 3群於各mode可被正確分出(作為其後各案之基準)', async function() {
        let rows = toRows(vals, ['x', 'y', 'z'])
        //e-means對12列之極小資料以預設配方(5個走訪)不保證分出真實群, 故只對k-medoids、k-means斷言; 其餘各案對e-means皆為「與對照版逐位相同」之斷言
        for (let mode of ['k-medoids', 'k-means']) {
            let r = await cl(rows, mode, false)
            assert.ok(isTruth(r.ginds), `${mode}之分群與真實群不一致, 請換資料或seed`)
        }
        let flat = vals.flat()
        assert.ok(new Set(flat).size === flat.length, '各格之值須逐筆相異')
    })

    //CL1: 欄名為'length'(其值為數字)之資料列, 不得被當類陣列
    it('CL1: 欄名為length(整數值, 會被lodash當類陣列之length)之資料列可分群, keys含length, 結果與改名為len者逐位相同(三mode x usePCA真假)', async function() {
        //length之值須為整數(lodash之isLength: 非負整數)才會被當類陣列; 各列之值逐筆相異(原第0欄乘100取整)
        let valsI = vals.map((v) => [Math.round(v[0] * 100), v[1], v[2]])
        assert.ok(new Set(valsI.map((v) => v[0])).size === 12 && valsI.every((v) => Number.isInteger(v[0]) && v[0] > 0))
        let rowsL = toRows(valsI, ['length', 'w', 'z'])
        let rowsN = toRows(valsI, ['len', 'w', 'z'])
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let a = await cl(rowsL, mode, usePCA)
                let b = await cl(rowsN, mode, usePCA)
                assert.deepStrictEqual(a.keys, ['length', 'w', 'z'], `${mode} usePCA=${usePCA}: keys`)
                assert.deepStrictEqual(a.ginds, b.ginds, `${mode} usePCA=${usePCA}: ginds`)
                assert.deepStrictEqual(a.gmat, b.gmat, `${mode} usePCA=${usePCA}: gmat`)
                if (mode !== 'e-means') {
                    assert.ok(isTruth(a.ginds), `${mode} usePCA=${usePCA}: 分群與真實群不一致`)
                }
            }
        }
    })

    it('CL1: length為唯一之數值欄(整數, 值大: 若被當類陣列之length走訪將走訪百萬次以上)或為字串時: 數值之length照常參與分群, 字串之length不入選(不報類陣列之錯)', async function() {
        //唯一數值欄為length(整數, 約一百萬至一百萬零數十, 逐筆相異)
        let rows1 = vals.map((v, i) => ({ length: 2 ** 20 + i * 3 + 1, tag: 't' + i }))
        for (let mode of MODES) {
            let r = await cl(rows1, mode, false)
            assert.deepStrictEqual(r.keys, ['length'], `${mode}: keys`)
            assert.deepStrictEqual(r.gmat.flat(2).sort((p, q) => p - q), rows1.map((o) => o.length).sort((p, q) => p - q), `${mode}: gmat之值`)
        }
        //length為字串(非數值): 不入選, 其餘欄照常
        let rows2 = vals.map((v, i) => ({ length: 'L' + i, w: v[1], z: v[2] }))
        for (let mode of MODES) {
            let r = await cl(rows2, mode, false)
            assert.deepStrictEqual(r.keys, ['w', 'z'], `${mode}: keys`)
        }
    })

    //CL1b: 各列欄集合不一致
    it('CL1: 各列缺不同欄(缺欄個數相同)時只取各列皆有之數值欄, 值不錯位(三mode)', async function() {
        //b、d為各列皆有之欄(依群而變), 另一欄為a(偶數列)或c(奇數列), 值為遠大於b、d之尺度;
        //偶數列之鍵序為 a,b,d、奇數列為 d,c,b(共同欄b、d之相對順序亦因列而異): 若依各列各自之鍵順序(或位置)取值, 第0欄會混入a、c之值或b、d互換
        let rows = vals.map((v, i) => (i % 2 === 0 ? { a: 1000 + i * 1.7, b: v[1], d: v[2] } : { d: v[2], c: 5000 + i * 2.3, b: v[1] }))
        for (let mode of MODES) {
            let r = await cl(rows, mode, false)
            assert.deepStrictEqual(r.keys, ['b', 'd'], `${mode}: keys`)
            //各原始列之取值恰為其b、d: 依ginds還原
            let got = new Array(12)
            r.ginds.forEach((inds, g) => {
                inds.forEach((ind, j) => {
                    got[ind] = r.gmat[g][j]
                })
            })
            assert.deepStrictEqual(got, vals.map((v) => [v[1], v[2]]), `${mode}: gmat之各列值`)
            if (mode !== 'e-means') {
                assert.ok(isTruth(r.ginds), `${mode}: 分群與真實群不一致`)
            }
        }
    })

    it('CL1: 只有部分列才有之欄(含僅後列才有、僅繼承而來者)不入選, 不拋維度不一致', async function() {
        let rows = toRows(vals, ['x', 'y'])
        rows[7].extra = 99.5 //僅一列才有
        rows[3] = Object.assign(Object.create({ y: vals[3][1] }), { x: vals[3][0] }) //y僅為繼承而來, 非自有
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let r = await cl(rows, mode, usePCA, 1)
                assert.deepStrictEqual(r.keys, ['x'], `${mode} usePCA=${usePCA}: keys`)
            }
        }
    })

    it('CL1: 後列之欄為自有但不可列舉時不入選(須為自有「可列舉」鍵, 非僅自有)', async function() {
        let rows = toRows(vals, ['x', 'y'])
        Object.defineProperty(rows[5], 'y', { value: vals[5][1], enumerable: false })
        for (let mode of MODES) {
            let r = await cl(rows, mode, false)
            assert.deepStrictEqual(r.keys, ['x'], `${mode}: keys`)
        }
    })

    //CL1c: 欄之去留與標記值出現在第幾列無關
    it('CL1: 欄含非有效數字之值時整欄略過, 與該值出現於第幾列(首列、中間、末列)無關', async function() {
        let bad = ['-', '', 'NP', null, undefined, true, false, NaN, Infinity, -Infinity, '0x10', 'Infinity', '1e400', '1e-400', new Number(1), 1n, [], {}]
        for (let b of bad) {
            for (let pos of [0, 5, 11]) {
                let rows = toRows(vals, ['a', 'b', 'c'])
                rows[pos].a = b
                let r = await cl(rows, 'k-medoids', false)
                assert.deepStrictEqual(r.keys, ['b', 'c'], `位置${pos}之${typeof b}值`)
            }
        }
    })

    //CL2: 字串數值欄
    it('CL2: 數字字串欄(含前後空白、科學記號、正負號、小數點寫法)轉為數字使用, 結果與數值欄逐位相同(三mode x usePCA真假), gmat為數字', async function() {
        let rowsN = toRows(vals, ['x', 'y', 'z'])
        //同一數值之不同寫法(往返後與原值逐位相同)
        let forms = [
            (v) => String(v),
            (v) => ` ${v} `,
            (v) => v.toExponential(),
            (v) => (v >= 0 ? `+${v}` : String(v)),
        ]
        let rowsS = toRows(vals, ['x', 'y', 'z'], (v, i, j) => forms[(i + j) % forms.length](v))
        assert.ok(rowsS.every((o) => typeof o.x === 'string' && typeof o.y === 'string' && typeof o.z === 'string'))
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let a = await cl(rowsS, mode, usePCA)
                let b = await cl(rowsN, mode, usePCA)
                assert.deepStrictEqual(a.keys, ['x', 'y', 'z'], `${mode} usePCA=${usePCA}: keys`)
                assert.deepStrictEqual(a.ginds, b.ginds, `${mode} usePCA=${usePCA}: ginds`)
                assert.deepStrictEqual(a.gmat, b.gmat, `${mode} usePCA=${usePCA}: gmat`)
            }
        }
        //usePCA為false時gmat為轉換後之數字
        let r = await cl(rowsS, 'k-means', false)
        assert.ok(r.gmat.flat(2).every((v) => typeof v === 'number'))
    })

    it('CL2: 十六進位字串、Infinity、字串Infinity、溢位與下溢之字串所成之欄不入選(isenum), 結果與只有x欄者相同', async function() {
        let rowsX = vals.map((v) => ({ x: v[0] }))
        let rows = vals.map((v) => ({ x: v[0], h: '0x10', n: Infinity, s: 'Infinity', o: '1e400', u: '1e-400' }))
        for (let mode of MODES) {
            let a = await cl(rows, mode, false)
            let b = await cl(rowsX, mode, false)
            assert.deepStrictEqual(a.keys, ['x'], `${mode}: keys`)
            assert.deepStrictEqual(a.ginds, b.ginds, `${mode}: ginds`)
            assert.deepStrictEqual(a.gmat, b.gmat, `${mode}: gmat`)
        }
    })

    it('有限數字原值不變(含-0, 以Object.is比對), 數字字串\'-0\'轉為-0', async function() {
        let rows = toRows(vals, ['x', 'y'])
        rows[2].x = -0
        rows[4].y = '-0'
        let r = await WCluster.cluster(rows, { mode: 'k-medoids', kNumber: 1, usePCA: false })
        assert.deepStrictEqual(r.keys, ['x', 'y'])
        let m = r.gmat[0]
        for (let i = 0; i < 12; i++) {
            let ex = [i === 2 ? -0 : vals[i][0], i === 4 ? -0 : vals[i][1]]
            assert.ok(Object.is(m[i][0], ex[0]) && Object.is(m[i][1], ex[1]), `第${i}列`)
        }
    })

    //無有效欄位
    it('無任何有效數值欄位時拒收(三mode x usePCA真假), 訊息固定不回顯值', async function() {
        let secret = 'SECRET-xyz-123'
        let rows = vals.map((v, i) => ({ a: `${secret}${i}`, b: null, c: i % 2 === 0 ? 1 : 'x', length: 'abc' }))
        for (let mode of MODES) {
            for (let usePCA of [false, true]) {
                let msg = await msgOf(() => cl(rows, mode, usePCA))
                assert.ok(msg === NO_EFF, `${mode} usePCA=${usePCA}: 訊息應為固定之${NO_EFF}`)
            }
        }
    })

    //欄序
    it('欄序: 整數形式之鍵先遞增排列, 其餘依首列之鍵順序; gmat各列之值與keys同序', async function() {
        let rows = vals.map((v) => {
            let o = {}
            o.b = v[0]
            o['10'] = v[1]
            o.a = v[2]
            o['2'] = v[0] + v[1]
            return o
        })
        let r = await cl(rows, 'k-medoids', false, 1)
        assert.deepStrictEqual(r.keys, ['2', '10', 'b', 'a'])
        let first = r.ginds.flatMap((inds, g) => inds.map((ind, j) => [ind, r.gmat[g][j]])).sort((p, q) => p[0] - q[0])
        assert.deepStrictEqual(first.map((p) => p[1]), rows.map((o) => [o['2'], o['10'], o.b, o.a]))
    })

    it('欄序依首列之鍵順序, 其他列之鍵插入順序不同(含末列)亦同, 各列之值皆依同一欄序取出', async function() {
        //首列之鍵順序為 b、a、c; 其餘列依列號輪流以 a,c,b / c,b,a / b,a,c 之插入順序建立
        let orders = [['b', 'a', 'c'], ['a', 'c', 'b'], ['c', 'b', 'a']]
        let rows = vals.map((v, i) => {
            let o = {}
            let ord = i === 0 ? orders[0] : orders[(i % 2) + 1]
            let src = { a: v[0], b: v[1], c: v[2] }
            for (let k of ord) {
                o[k] = src[k]
            }
            return o
        })
        assert.deepStrictEqual(Object.keys(rows[11]), ['c', 'b', 'a'])
        let r = await cl(rows, 'k-medoids', false, 1)
        assert.deepStrictEqual(r.keys, ['b', 'a', 'c'])
        let got = new Array(12)
        r.ginds.forEach((inds, g) => {
            inds.forEach((ind, j) => {
                got[ind] = r.gmat[g][j]
            })
        })
        assert.deepStrictEqual(got, vals.map((v) => [v[1], v[0], v[2]]))
    })

    //K4: 檢測之值即使用之值(每格只讀一次)
    it('K4: 每格只讀一次, 檢測通過之值即使用之值(第一次讀為有效字串、其後讀為非數字之存取器仍以第一次讀之值轉值)', async function() {
        let reads = new Array(12).fill(0)
        let rows = vals.map((v, i) => {
            let o = {}
            Object.defineProperty(o, 'a', {
                enumerable: true,
                get() {
                    reads[i]++
                    return reads[i] === 1 ? String(v[0]) : 'not-a-number'
                },
            })
            o.b = v[1]
            o.c = v[2]
            return o
        })
        let r = await WCluster.cluster(rows, { mode: 'k-medoids', kNumber: 1, usePCA: false })
        assert.deepStrictEqual(r.keys, ['a', 'b', 'c'])
        assert.deepStrictEqual(reads, new Array(12).fill(1))
        for (let i = 0; i < 12; i++) {
            assert.deepStrictEqual(r.gmat[0][i], [vals[i][0], vals[i][1], vals[i][2]])
        }
    })

    //CL4: rd.strictInt, seed與-0
    it('CL4: seed為-0、\'-0\'、0時結果逐位相同(k-means、e-means; 以rd.strictInt轉值, -0為0)', async function() {
        let rows = toRows(vals, ['x', 'y', 'z'])
        for (let mode of ['k-means', 'e-means']) {
            let base = await WCluster.cluster(rows, { mode, kNumber: 3, seed: 0, usePCA: false })
            for (let sd of [-0, '-0', '0', ' 0 ']) {
                let r = await WCluster.cluster(rows, { mode, kNumber: 3, seed: sd, usePCA: false })
                assert.deepStrictEqual(r.ginds, base.ginds, `${mode} seed=${Object.is(sd, -0) ? '-0' : JSON.stringify(sd)}: ginds`)
                assert.deepStrictEqual(r.gmat, base.gmat, `${mode} seed=${Object.is(sd, -0) ? '-0' : JSON.stringify(sd)}: gmat`)
            }
        }
    })

})
