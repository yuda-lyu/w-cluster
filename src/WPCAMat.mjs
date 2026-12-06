
import get from 'lodash-es/get.js'
import size from 'lodash-es/size.js'
import isearr from 'wsemi/src/isearr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { PCA } from 'ml-pca'


function WPCAMat(data, opt = {}) {

    //check
    if (!isearr(data)) {
        throw new Error('data is not eff. array')
    }

    //rd, opt之讀取器(wsemi getOptReader, 規格V4、V11、K3): 只讀一般物件之自有屬性, 每鍵只讀一次, 讀取拋錯(存取器拋錯)之鍵與非預期之輸入視為未給而取預設;
    //本入口無K3例外之嚴格鍵, 故opt為非一般物件(陣列、函數、Date、類別實例、已撤銷之Proxy等)時整份視為未給(規格V4丙), 不拒收;
    //opt.debug為true時非預期之輸入另經opt.funLog(否則console.warn)輸出警告(固定詞彙, 不含輸入值)
    let rd = getOptReader('w-cluster PCA', opt)

    //scale, true: divide by the standard deviation
    let scale = rd('scale', true, isbol, 'a boolean', 'true')

    //nCompNIPALS, with NIPALS. 指定PCA降維后的特徵數, 也就是降維后的維度
    //  一般執行參數(K3): 須為正整數(數字或數字字串, 以rd.int讀取並轉值, K4), 給了而無效(0、負數、非整數、非數字字串、Infinity、NaN、布林等)視為未給而取預設2, 不報錯(opt.debug為true時警告);
    //  有效值超過資料之維度時於下方拒收(上限取決於資料, 沿用既有)
    let nCompNIPALS = rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')

    //n
    let n = size(get(data, 0, []))

    //check
    if (n === 0) {
        throw new Error('invalid dimension of data')
    }

    //check
    if (nCompNIPALS > n) {
        throw new Error(`nCompNIPALS[${nCompNIPALS}] is more than the dimension[${n}] of data`)
    }

    //pca
    let method = 'NIPALS' //SVD NIPALS
    let pca = new PCA(data, { method, scale, nCompNIPALS })
    // console.log('pca', pca)

    // //getEigenvalues
    // let eiva = pca.getEigenvalues()
    // // console.log('eiva', eiva)

    // //getEigenvectors
    // let eivt = pca.getEigenvectors()
    // // console.log('eivt', eivt)

    // //getCumulativeVariance
    // let cmv = pca.getCumulativeVariance()
    // // console.log('cmv', cmv)

    //predict
    let tf = pca.predict(data)
    // console.log('tf', tf)

    //res
    let res = tf.toJSON()
    // console.log('res', res)

    // //invert
    // let itf = pca.invert(tf)
    // console.log('itf', itf)

    // //res
    // let res = itf.toJSON()
    // // console.log('res', res)

    return res
}

export default WPCAMat
