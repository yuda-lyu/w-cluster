import isenum from 'wsemi/src/isenum.mjs'
import isArrOrTypedArr from 'wsemi/src/isArrOrTypedArr.mjs'


//ARR_LEN_MAX, 陣列長度之上限(2^32 - 1)
const ARR_LEN_MAX = 4294967295


//isArrLen, 是否為合法之陣列長度(非負整數且不大於2^32 - 1; 字串、小數、負數、NaN、Infinity皆否)
function isArrLen(v) {
    return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX
}


//lenOf, 讀取v之length(只讀一次): 非合法之陣列長度(Proxy等可回報字串或非整數之length, 使配置與走訪失準而略過格值檢測)或讀取拋錯者為-1
function lenOf(v) {
    try {
        let n = v.length
        return isArrLen(n) ? n : -1
    }
    catch (err) {
        return -1
    }
}


//arrLenOf, 須為陣列之外層輸入(cluster、PCA之data, jaccardBitset、phiBitset之rows)之長度, 非陣列者為-1(各入口自行組拒收訊息)
//  以Array.isArray判定, 不看Symbol.toStringTag: 自設標籤之真陣列照收, 仿冒標籤之物件拒收; 判定時拋錯者(已撤銷之Proxy)同為-1
function arrLenOf(v) {
    try {
        return Array.isArray(v) ? lenOf(v) : -1
    }
    catch (err) {
        return -1
    }
}


//rowOf, 取rows之第i列與其長度(列與其length各只讀一次): 須為陣列或型別陣列且length合法, d非null時長度另須為d; 不合或讀取拋錯者以固定訊息拒收(只帶位置, name為該輸入之參數名)
function rowOf(rows, i, d, name) {
    let row = null
    let len = -1
    try {
        row = rows[i]
        len = isArrOrTypedArr(row) ? lenOf(row) : -1
    }
    catch (err) {} //讀取拋錯者len仍為-1, 於下拒收
    if (len < 0) {
        throw new Error(`invalid ${name}[${i}]: must be an array`)
    }
    if (d !== null && len !== d) {
        throw new Error(`invalid ${name}[${i}]: must have the same length as ${name}[0]`)
    }
    return { row, len }
}


//numAt, 取row之第k格(陣列之索引或物件之鍵; 只讀一次)並轉值: 以wsemi isenum判定, 有效者以Number轉值(K4), 無效或讀取拋錯者為NaN(各入口自行組拒收訊息)
function numAt(row, k) {
    try {
        let v = row[k]
        return isenum(v) ? Number(v) : NaN
    }
    catch (err) {
        return NaN
    }
}


/**
 * 取外層data之列數: 須為陣列且至少1列, 否則拋 data is not eff. array(WCluster.cluster與WCluster.PCA共用)
 *
 * 不用wsemi isearr: 其對僅1個元素之陣列另以該元素是否為空值判定, 使單列之[[]]、[null]、[NaN]等在此即被拒, 得不到該列、該格之位置訊息;
 * 判定與length之讀取見arrLenOf。
 *
 * @param {Array} data 輸入數據陣列
 * @returns {Number} 回傳列數(1以上之整數)
 */
function rowCountOf(data) {
    let n = arrLenOf(data)
    if (n < 1) {
        throw new Error('data is not eff. array')
    }
    return n
}


/**
 * 數值矩陣(各列為數字之陣列)之單一入口: 檢測並轉值(規格 K2、K4、N1、N2、V19、V20)
 *
 * WCluster.cluster之mat路徑與WCluster.PCA共用本函數(不各寫一份); 三種mode、usePCA有無、funDist有無一律同一規則。
 *
 * 規則:
 *   1. data為必須參數: 須為至少1列之陣列(見rowCountOf), 否則拋 data is not eff. array;
 *   2. 各列須為非空陣列(亦收型別陣列, 如Float64Array; 呼叫端另有之限制不在此)且與首列等長; 先驗全部列之形狀(此時不讀任何一格), 再驗各格;
 *   3. 各格以wsemi isenum判定(有限數字, 或去頭尾空白後為十進位寫法之數字字串且轉換後為有限數、未下溢; 標記字串、null、undefined、布林、NaN、±Infinity、BigInt、包裝物件等皆無效),
 *      通過後以Number轉值使用(K4: 檢測之值即使用之值), 每格只讀一次;
 *   4. 任一不符即拋錯, 訊息只帶位置不帶輸入值: invalid data[i]: must be an array、invalid data[0]: must be a non-empty array、
 *      invalid data[i]: must have the same length as data[0]、invalid data[i][j]: must be a valid number; 僅1列之data亦同(如[[]]、[null]、[NaN]);
 *      讀取列、列之length或各格時拋錯者視同不符, 不外露讀取所拋之訊息;
 *   5. 回傳新陣列(各列為新的一般陣列, 各格為數字), 不改寫使用端之資料(使用端之列與其各格維持原樣)。
 *
 * 不含e-means另有之絕對值上限(1e100, 見WClusterUtil checkMaxAbs), 該上限由WClusterCore於PCA之前對本函數之回傳另行檢測。
 *
 * @param {Array} data 輸入數值矩陣，各列為等長之數字陣列(元素為數字或數字字串)
 * @returns {Array} 回傳轉值後之矩陣(各列為新的一般陣列，各格為數字)
 */
function checkMat(data) {
    let n = rowCountOf(data)

    //先驗各列之形狀(各格尚未讀取), 每列與其length各只讀一次
    let rows = new Array(n)
    let d = null
    for (let i = 0; i < n; i++) {
        let { row, len } = rowOf(data, i, d, 'data')
        if (len === 0) { //其後各列之長度同首列, 故只於首列成立
            throw new Error('invalid data[0]: must be a non-empty array')
        }
        d = len
        rows[i] = row
    }

    //各格: isenum判定後以Number轉值, 每格只讀一次
    let mat = new Array(n)
    for (let i = 0; i < n; i++) {
        let row = rows[i]
        let r = new Array(d)
        for (let j = 0; j < d; j++) {
            let v = numAt(row, j)
            if (Number.isNaN(v)) {
                throw new Error(`invalid data[${i}][${j}]: must be a valid number`)
            }
            r[j] = v
        }
        mat[i] = r
    }

    return mat
}


export { rowCountOf, arrLenOf, lenOf, rowOf, numAt }
export default checkMat
