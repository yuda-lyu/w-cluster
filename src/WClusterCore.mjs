import each from 'lodash-es/each.js'
import size from 'lodash-es/size.js'
import map from 'lodash-es/map.js'
import isbol from 'wsemi/src/isbol.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import WPCAMat from './WPCAMat.mjs'
import WClusterMat from './WClusterMat.mjs'


//可用之分群方法(WClusterMat亦依此白名單, 其他值視為'k-medoids')
const MODES = ['k-medoids', 'k-means', 'e-means']


//getEffMat, 由物件陣列(ltdt, 各列已為非空之一般物件)取有效欄位與其數據(規格K4、N1、N2)
//  有效欄位: 每一列皆有該欄(自有可列舉字串鍵)且其值皆為有效數字(wsemi isenum: 有限數字, 或去頭尾空白後為十進位寫法之數字字串, 轉換後為有限數且未下溢);
//    任一列缺該欄、或該欄任一列之值不是有效數字(null、undefined、布林、NaN、±Infinity、'0x10'、'Infinity'、標記字串如'-'等)者整欄略過, 與該列為第幾列無關;
//    各列欄集合不一致時不拒絕、不補值, 只取各列皆有之數值欄(每列之值依同一欄序取出, 不因缺欄而錯位)
//  欄序: 依首列之Object.keys(僅首列有之欄才可能各列皆有; 整數形式之鍵依JavaScript物件規則先遞增排列); 'length'視為一般欄名
//    (不用lodash each/values: 其對含數字length鍵之物件當類陣列走訪, 取不到或取錯欄)
//  每格只讀一次, 檢測通過後以Number轉值使用(K4, 檢測之值即使用之值): 數字字串轉為數字, 有限數字原值不變(含-0)
//  無任何有效欄位時拋錯(不靜默以空向量分群)
function getEffMat(ltdt) {
    let n = ltdt.length
    let ks = []
    let cols = []
    for (let k of Object.keys(ltdt[0])) {
        let col = new Array(n)
        let eff = true
        for (let i = 0; i < n; i++) {
            let dt = ltdt[i]
            if (!Object.prototype.propertyIsEnumerable.call(dt, k)) {
                eff = false
                break
            }
            let v = dt[k]
            if (!isenum(v)) {
                eff = false
                break
            }
            col[i] = Number(v)
        }
        if (eff) {
            ks.push(k)
            cols.push(col)
        }
    }
    if (ks.length === 0) {
        throw new Error('data has no effective numeric column')
    }
    let mat = new Array(n)
    for (let i = 0; i < n; i++) {
        let r = new Array(cols.length)
        for (let j = 0; j < cols.length; j++) {
            r[j] = cols[j][i]
        }
        mat[i] = r
    }
    return { ks, mat }
}


async function WClusterCore(data, opt = {}) {

    //check
    if (!isearr(data)) {
        throw new Error('data is not eff. array')
    }

    //n, 數據列數
    let n = size(data)

    //rd, opt之讀取器(wsemi getOptReader, 規格V4、V11、K3): 只讀一般物件之自有屬性, 每鍵只讀一次, 讀取拋錯(存取器拋錯)之鍵與非預期之輸入視為未給而取預設;
    //opt.debug為true時非預期之輸入另經opt.funLog(否則console.warn)輸出警告(固定詞彙, 不含輸入值).
    //本入口有K3例外之嚴格鍵(kNumber、seed, 以rd.strictInt讀: 給了而無效即拒), 故opt為非一般物件(陣列、函數、Date、類別實例、已撤銷之Proxy等, 判型為'invalid'、'unreadable')時,
    //rd.strictInt拋'invalid opt: must be a readable object'(拒收, 規格V4丙), 不視為未給; opt為undefined、null視為未給
    let rd = getOptReader('w-cluster cluster', opt)

    //mode, 非預期之值視為'k-medoids'(WClusterMat亦依同一白名單)
    let mode = rd('mode', 'k-medoids', (v) => MODES.includes(v), `one of 'k-medoids', 'k-means', 'e-means'`, `'k-medoids'`)

    //kNumber, K3例外(決定分群數, 規格§11〈決定資料口徑之opt比照〉): 須為1至n(數據列數)之整數(數字或數字字串), 給了而無效即拒, undefined、null取預設2; 檢測後以轉換後之數值使用(K4)
    let kNumber = rd.strictInt('kNumber', 2, { min: 1, max: n }, 'an integer from 1 to the number of data rows')

    //seed, K3例外(決定可重現性, 規格§11〈決定可重現性之opt比照〉): 僅k-means、e-means使用(k-medoids不使用, 不讀取); 須為安全整數(數字或數字字串), 給了而無效即拒, undefined、null視為未給(隨機初始化); 同樣以rd.strictInt讀取並轉值
    let seed = null
    if (mode === 'k-means' || mode === 'e-means') {
        seed = rd.strictInt('seed', null, {}, 'a safe integer')
    }

    //usePCA
    let usePCA = rd('usePCA', true, isbol, 'a boolean', 'true')

    //nCompNIPALS
    //  一般執行參數(K3): 須為正整數(數字或數字字串, 以rd.int讀取並轉值, K4), 給了而無效(0、負數、非整數、非數字字串、Infinity、NaN、布林等)視為未給而取預設2, 不報錯(opt.debug為true時警告);
    //  有效值超過資料之維度時由WPCAMat拒收(上限取決於資料, 沿用既有)
    let nCompNIPALS = rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')
    // console.log('nCompNIPALS', nCompNIPALS)

    //funDist
    let funDist = rd('funDist', null, isfun, 'a function', 'the Euclidean distance')

    //useMethod, 非'simple'者皆用'fasterPAM'(WClusterMat之既有判定)
    let useMethod = rd('useMethod', 'fasterPAM', (v) => v === 'fasterPAM' || v === 'simple', `one of 'fasterPAM', 'simple'`, `'fasterPAM'`)

    //e-means專用選項(僅於mode為'e-means'時讀取, 其他mode不讀取以維持其行為不變; 由WClusterMat/WEmeans檢測, 非預期之輸入視為未給)
    //經rd.read讀取(只讀自有屬性、每鍵只讀一次、讀取拋錯者視為未給); debug、funLog以rd.debug、rd.funLog轉傳(使WEmeans之警告同出於本入口之opt.debug、opt.funLog)
    let optEmeans = {}
    if (mode === 'e-means') {
        optEmeans = {
            nEpochs: rd.read('nEpochs'),
            batchSize: rd.read('batchSize'),
            alpha0: rd.read('alpha0'),
            batchLaw: rd.read('batchLaw'),
            unusedThreshold: rd.read('unusedThreshold'),
            init: rd.read('init'),
            debug: rd.debug,
            funLog: rd.funLog,
        }
    }

    let type = ''
    let iobj = 0
    let imat = 0
    each(data, (v) => {
        if (iseobj(v)) {
            iobj += 1
        }
        else if (isearr(v)) {
            imat += 1
        }
    })
    if (iobj === n) {
        type = 'obj'
    }
    else if (imat === n) {
        type = 'mat'
    }
    else {
        throw new Error('data is not of the same type')
    }

    let ks = null
    let mat
    if (type === 'obj') {

        //getEffMat, 有效欄位與其數據(各格檢測後以Number轉值)
        let r = getEffMat(data)
        ks = r.ks
        mat = r.mat

    }
    else {
        mat = data
    }

    //WPCAMat
    let pcad = mat
    if (usePCA) {
        pcad = WPCAMat(mat, { nCompNIPALS })
    }

    //WClusterMat
    let ginds = await WClusterMat(pcad, { kNumber, mode, seed, funDist, useMethod, ...optEmeans })

    //gmat
    let gmat = map(ginds, (inds) => {
        return map(inds, (ind) => {
            return pcad[ind]
        })
    })

    //gltdt
    let gltdt = map(ginds, (inds) => {
        return map(inds, (ind) => {
            return data[ind]
        })
    })

    return {
        keys: ks,
        ginds, //各群所屬樣本指標
        gmat, //各群所屬主成份分析轉換後樣本數據
        gltdt, //各群所屬原始樣本數據
    }
}


export default WClusterCore
