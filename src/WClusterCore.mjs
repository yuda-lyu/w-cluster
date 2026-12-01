import each from 'lodash-es/each.js'
import size from 'lodash-es/size.js'
import map from 'lodash-es/map.js'
import values from 'lodash-es/values.js'
import dtpick from 'wsemi/src/dtpick.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import cint from 'wsemi/src/cint.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import WPCAMat from './WPCAMat.mjs'
import WClusterMat from './WClusterMat.mjs'


//可用之分群方法(WClusterMat亦依此白名單, 其他值視為'k-medoids')
const MODES = ['k-medoids', 'k-means', 'e-means']


function getEffKeys(ltdt) {
    let ks = {}
    each(ltdt, (dt) => {
        each(dt, (v, k) => {
            if (!ks[k]) {
                ks[k] = 0
            }
            if (ks[k] === 0 && isnum(v)) {
                ks[k] = 1
            }
            if (ks[k] === 1 && !isnum(v)) {
                ks[k] = -1
            }
        })
    })
    let r = []
    each(ks, (v, k) => {
        if (v === 1) {
            r.push(k)
        }
    })
    return r
}


function getEffData(ltdt, ks) {
    let rs = map(ltdt, (dt) => {
        let cs = dtpick(dt, ks)
        let vs = values(cs)
        return vs
    })
    return rs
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
    //本入口有K3例外之嚴格鍵(kNumber、seed, 以rd.strict讀: 給了而無效即拒), 故opt為非一般物件(陣列、函數、Date、類別實例、已撤銷之Proxy等, 判型為'invalid'、'unreadable')時,
    //rd.strict拋'invalid opt: must be a readable object'(拒收, 規格V4丙), 不視為未給; opt為undefined、null視為未給
    let rd = getOptReader('w-cluster cluster', opt)

    //mode, 非預期之值視為'k-medoids'(WClusterMat亦依同一白名單)
    let mode = rd('mode', 'k-medoids', (v) => MODES.includes(v), `one of 'k-medoids', 'k-means', 'e-means'`, `'k-medoids'`)

    //kNumber, K3例外(決定分群數, 規格§11〈決定資料口徑之opt比照〉): 須為1至n(數據列數)之整數(數字或數字字串), 給了而無效即拒, undefined、null取預設2; 檢測後以轉換後之數值使用(K4)
    let kNumber = Number(rd.strict('kNumber', 2, (v) => iseint(v, { min: 1, max: n }), 'an integer from 1 to the number of data rows'))

    //seed, K3例外(決定可重現性, 規格§11〈決定可重現性之opt比照〉): 僅k-means、e-means使用(k-medoids不使用, 不讀取); 須為安全整數(數字或數字字串), 給了而無效即拒, undefined、null視為未給(隨機初始化)
    let seed = null
    if (mode === 'k-means' || mode === 'e-means') {
        let v = rd.strict('seed', null, (x) => iseint(x), 'a safe integer')
        seed = v === null ? null : Number(v)
    }

    //usePCA
    let usePCA = rd('usePCA', true, isbol, 'a boolean', 'true')

    //nCompNIPALS
    let nCompNIPALS = cint(rd('nCompNIPALS', 2, isnum, 'a number', '2'))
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

        //getEffKeys
        ks = getEffKeys(data)

        //getEffData
        mat = getEffData(data, ks)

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
