
import isbol from 'wsemi/src/isbol.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { PCA } from 'ml-pca'


//WPCAMat只收已檢測之數值矩陣(WClusterCheckMat checkMat之回傳: 非空陣列, 各列為等長之非空數字陣列, 或物件陣列經getEffMat取得之矩陣), 不再重複檢測data
function WPCAMat(data, opt = {}) {

    //rd, opt之讀取器(wsemi getOptReader, 規格V4、V11、K3): 只讀一般物件之自有屬性, 每鍵只讀一次, 讀取拋錯(存取器拋錯)之鍵與非預期之輸入視為未給而取預設;
    //本入口無K3例外之嚴格鍵, 故opt為非一般物件(陣列、函數、Date、類別實例、已撤銷之Proxy等)時整份視為未給(規格V4丙), 不拒收;
    //opt.debug為true時非預期之輸入另經opt.funLog(否則console.warn)輸出警告(固定詞彙, 不含輸入值); keys使全部業務鍵先於debug、funLog讀取(規格V11)
    let rd = getOptReader('w-cluster PCA', opt, { keys: ['scale', 'nCompNIPALS'] })

    //scale, true: divide by the standard deviation
    let scale = rd('scale', true, isbol, 'a boolean', 'true')

    //nCompNIPALS, with NIPALS. 指定PCA降維后的特徵數, 也就是降維后的維度
    //  一般執行參數(K3): 須為正整數(數字或數字字串, 以rd.int讀取並轉值, K4), 給了而無效(0、負數、非整數、非數字字串、Infinity、NaN、布林等)視為未給而取預設2, 不報錯(opt.debug為true時警告);
    //  有效值超過資料之維度時於下方拒收(上限取決於資料, 沿用既有)
    let nCompNIPALS = rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')

    //n, 資料之維度(各列之元素數)
    let n = data[0].length

    //check, 超過資料之維度即拒(上限取決於資料而非opt本身, 不取預設); 訊息為固定詞彙, 只帶資料之維度, 不帶使用端給的nCompNIPALS(K9)
    if (nCompNIPALS > n) {
        throw new Error(`invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[${n}] of data`)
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
