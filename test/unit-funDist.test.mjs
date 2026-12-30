import assert from 'assert/strict'
import WCluster from '../src/WCluster.mjs'
import * as pam from '../src/pamMedoids.mjs'
import { claraMedoids, assignAll } from '../src/claraMedoids.mjs'
import { phiBitset } from '../src/phiBitset.mjs'
import { jaccardBitset } from '../src/jaccardBitset.mjs'


let { pamMedoids, distMatrixOf, distOf } = pam
let checkDist = (...args) => pam.checkDist(...args)


//規格來源: README與JSDoc之funDist說明: 各函數之funDist之回傳值須為非負之有限數(number), 否則拋 invalid funDist(i, j): must return a non-negative finite number
//  (i、j為列索引; 不帶回傳值, K9); 使用使用者之funDist之每一條路徑(cluster之兩種後端、pamMedoids、claraMedoids之樣本方陣與全體指派)同一判準、同一訊息

const DATA = () => [[1.1, 2.3], [1.2, 1.9], [0.7, 2.1], [51.3, 62.2], [52.4, 61.9], [50.6, 60.8]]
const METHODS = ['fasterPAM', 'simple']
const MSG = (i, j) => `invalid funDist(${i}, ${j}): must return a non-negative finite number`
const RE_MSG = /^invalid funDist\((\d+), (\d+)\): must return a non-negative finite number$/

let euclid = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)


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


//無效之回傳值(名稱, 值)
const BAD = [
    ['NaN', NaN],
    ['undefined', undefined],
    ['null', null],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['-1', -1],
    ['負之捨入值', -1e-17],
    ['數字字串', '1'],
    ['布林', true],
    ['BigInt', 1n],
    ['物件', {}],
    ['Promise', Promise.resolve(1)],
]


describe('cluster之funDist: 回傳值須為非負之有限數', function() {

    for (let [name, v] of BAD) {
        it(`回傳${name}: 兩種後端、usePCA開關皆reject, 訊息固定且同pamMedoids、claraMedoids`, async function() {
            for (let useMethod of METHODS) {
                for (let usePCA of [false, true]) {
                    let m = await msgOf(() => WCluster.cluster(DATA(), { kNumber: 2, usePCA, useMethod, funDist: () => v }))
                    assert.match(String(m), RE_MSG, `${useMethod} usePCA=${usePCA}`)
                }
            }
            assert.equal(await msgOf(() => WCluster.cluster(DATA(), { kNumber: 2, usePCA: false, funDist: () => v })), MSG(0, 1))
            assert.equal(await msgOf(() => pamMedoids(6, () => v, 2)), MSG(0, 1))
            assert.match(String(await msgOf(() => claraMedoids(6, () => v, 2, { seed: 1 }))), RE_MSG)
            assert.equal(await msgOf(() => distMatrixOf([0, 1], () => v)), MSG(0, 1))
            assert.equal(await msgOf(() => assignAll(2, [0], () => v)), MSG(1, 0))
            assert.equal(await msgOf(() => distOf(() => v, 3, 4)), MSG(3, 4))
            assert.equal(await msgOf(() => checkDist(v, 5, 6)), MSG(5, 6))
        })
    }

    it('僅一對之距離無效: 訊息之索引即該兩列', async function() {
        for (let useMethod of METHODS) {
            let data = DATA()
            let hit = (a, b) => (a[0] === data[1][0] && b[0] === data[4][0]) || (a[0] === data[4][0] && b[0] === data[1][0])
            let m = await msgOf(() => WCluster.cluster(data, { kNumber: 3, usePCA: false, useMethod, funDist: (a, b) => (hit(a, b) ? NaN : euclid(a, b)) }))
            let r = RE_MSG.exec(String(m))
            assert.ok(r !== null, `${useMethod}: ${m}`)
            assert.deepEqual([Number(r[1]), Number(r[2])].sort(), [1, 4], useMethod)
        }
        assert.equal(await msgOf(() => WCluster.cluster(DATA(), { kNumber: 2, usePCA: false, funDist: (a, b) => (a[0] === 0.7 && b[0] === 50.6 ? NaN : 1) })), MSG(2, 5))
    })

    it('僅反向(後列對前列)之距離無效: simple兩個方向皆呼叫, 每次之回傳值皆檢測; fasterPAM只呼叫前列對後列', async function() {
        let data = DATA()
        let idx = (r) => data.findIndex((v) => v[0] === r[0])
        let calls = { fasterPAM: 0, simple: 0 }
        for (let useMethod of METHODS) {
            let funDist = (a, b) => {
                let back = idx(a) > idx(b)
                calls[useMethod] += back ? 1 : 0
                return back ? NaN : euclid(a, b)
            }
            let m = await msgOf(() => WCluster.cluster(data, { kNumber: 2, usePCA: false, useMethod, funDist }))
            if (useMethod === 'simple') {
                let r = RE_MSG.exec(String(m))
                assert.ok(r !== null && Number(r[1]) > Number(r[2]), String(m))
            }
            else {
                assert.equal(m, null)
            }
        }
        assert.deepEqual(calls, { fasterPAM: 0, simple: 1 })
    })

    it('有效值(0、極小值、極大之有限值)照常使用; 回傳有效距離時結果與檢測前之定義相同', async function() {
        assert.equal(checkDist(0, 0, 1), 0)
        assert.equal(checkDist(5e-324, 0, 1), 5e-324)
        assert.equal(checkDist(Number.MAX_VALUE, 0, 1), Number.MAX_VALUE)
        for (let useMethod of METHODS) {
            let a = await WCluster.cluster(DATA(), { kNumber: 2, usePCA: false, useMethod, funDist: euclid })
            let b = await WCluster.cluster(DATA(), { kNumber: 2, usePCA: false, useMethod })
            assert.deepEqual(a, b, useMethod)
            assert.deepEqual(a.ginds.map((g) => g.slice().sort()).sort(), [[0, 1, 2], [3, 4, 5]], useMethod)
        }
    })

    it('funDist收到之引數仍為兩數字陣列(不因檢測而改變), 其拋錯原樣reject', async function() {
        for (let useMethod of METHODS) {
            let ok = true
            let cnt = 0
            await WCluster.cluster(DATA(), {
                kNumber: 2,
                usePCA: false,
                useMethod,
                funDist: (...args) => {
                    cnt += 1
                    ok = ok && args.length === 2 && args.every((t) => Array.isArray(t) && t.length === 2)
                    return euclid(...args)
                },
            })
            assert.ok(ok && cnt > 0, useMethod)
            assert.equal(await msgOf(() => WCluster.cluster(DATA(), {
                kNumber: 2,
                usePCA: false,
                useMethod,
                funDist: () => {
                    throw new Error('from user')
                },
            })), 'from user', useMethod)
        }
    })

    it('funDist之值皆有限而總和溢位: 兩種後端皆拒收固定訊息(原靜默換入較差之中心)', async function() {
        let xs = [[0], [1], [2], [3], [4], [100], [101]]
        for (let useMethod of METHODS) {
            for (let u of [1e308 / 101, 1e306]) { //單一距離至多1e308, 21對之總和溢位
                let m = await msgOf(() => WCluster.cluster(xs, { kNumber: 2, usePCA: false, useMethod, funDist: (a, b) => Math.abs(a[0] - b[0]) * u }))
                assert.equal(m, 'invalid funDist: must return distances whose sum is finite', `${useMethod} ${u}`)
            }
        }
        assert.equal(pam.MSG_SUM, 'invalid funDist: must return distances whose sum is finite')
    })

    it('單一距離無效先於總和之檢查: 仍為帶索引之訊息', async function() {
        for (let useMethod of METHODS) {
            let m = await msgOf(() => WCluster.cluster([[0], [1], [2]], { kNumber: 1, usePCA: false, useMethod, funDist: (a, b) => (a[0] + b[0] === 3 ? Infinity : 1.7e308) }))
            assert.equal(m, MSG(1, 2), useMethod)
        }
    })

    it('總和有限之極大距離照常分群: 與同一組距離乘上2^-500者之結果相同(乘2之冪不改變大小次序), 兩種後端', async function() {
        let a = 7
        let rnd = () => {
            a = (a * 48271) % 2147483647
            return a / 2147483647
        }
        let cnt = 0
        for (let t = 0; t < 300; t++) {
            let n = 3 + (t % 8)
            let D = Array.from({ length: n }, () => new Array(n).fill(0))
            let s = 0
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    D[i][j] = D[j][i] = Math.round(rnd() * 1000) + 1
                    s += D[i][j]
                }
            }
            let u = 2 ** Math.floor(Math.log2(Number.MAX_VALUE / s)) //總和介於最大值之一半與最大值之間
            assert.ok(Number.isFinite(s * u) && s * u > Number.MAX_VALUE / 2)
            let xs = D.map((_, i) => [i])
            for (let useMethod of METHODS) {
                for (let kNumber = 1; kNumber < n; kNumber += 2) {
                    let big = await WCluster.cluster(xs, { kNumber, usePCA: false, useMethod, funDist: (p, q) => D[p[0]][q[0]] * u })
                    let small = await WCluster.cluster(xs, { kNumber, usePCA: false, useMethod, funDist: (p, q) => D[p[0]][q[0]] * u * 2 ** -500 })
                    assert.deepEqual(big.ginds, small.ginds, `${t} ${useMethod} ${kNumber}`)
                    cnt += 1
                }
            }
        }
        assert.ok(cnt > 1000)
    })

    it('未給funDist而內建歐氏距離溢位: 兩種後端皆拒收固定訊息(原靜默分錯群), 不含輸入值; 未溢位者照常', async function() {
        for (let useMethod of METHODS) {
            for (let v of [1e155, 1e200, 1e308]) {
                let m = await msgOf(() => WCluster.cluster([[v, 0], [-v, 0], [1, 0]], { kNumber: 2, usePCA: false, useMethod }))
                assert.equal(m, 'invalid data: must give distances whose sum is finite', `${useMethod} ${v}`)
            }
            let r = await WCluster.cluster([[1e150, 0], [-1e150, 0], [1.1e150, 0]], { kNumber: 2, usePCA: false, useMethod })
            assert.deepEqual(r.ginds.map((g) => g.slice().sort()).sort(), [[0, 2], [1]], useMethod)
        }
    })

    it('phiBitset、jaccardBitset所產之funDist通過檢測(含全0、全1列)', async function() {
        let rows = [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1], [0, 0, 0, 0], [1, 1, 1, 1]]
        for (let pack of [phiBitset(rows), jaccardBitset(rows)]) {
            for (let useMethod of METHODS) {
                let r = await WCluster.cluster(pack.data, { kNumber: 2, usePCA: false, useMethod, funDist: pack.funDist })
                assert.equal(r.ginds.flat().length, 6, useMethod)
            }
        }
    })

})
