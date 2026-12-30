
import isbol from 'wsemi/src/isbol.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { PCA } from 'ml-pca'


//RANK_EPS, 有效成分之門檻: 該成分之平方和(得分之平方和)須大於(置中、縮放後矩陣之平方和 × 本值), 否則視為秩已用盡, 該成分及其後之得分記0(規則帳本 R-PCA-01)
//  為何須有門檻: 欄位完全相關或列數少時, 秩少於所求之成分數; NIPALS於殘差恰為0時得NaN(0除以0), 於殘差為捨入雜訊時得任意方向, 其得分可與真實成分一樣大, 分群即依雜訊而分
//  為何取Number.EPSILON(即成分之相對大小約1.5e-8): 相對大小為r之成分, NIPALS得分之誤差約為(EPSILON ÷ r); 記0之誤差為r本身; 兩者於r為EPSILON之平方根時相等, 低於此者記0較準, 高於此者照算較準
//  為相對量, 與資料之單位無關
const RANK_EPS = Number.EPSILON


//sumSquares, data依PCA之平均與標準偏差置中、縮放後之平方和
//  超過浮點可表示範圍者拒收: 此時各成分皆為NaN或某欄被當成0, 分群將靜默分錯; 縮放時另查標準偏差(為Infinity者該欄縮放後恆為0, 平方和看不出)
function sumSquares(data, { means, stdevs }) {
    let s = 0
    for (let row of data) {
        for (let j = 0; j < means.length; j++) {
            let z = row[j] - means[j]
            if (stdevs) {
                z /= stdevs[j]
            }
            s += z * z
        }
    }
    if (!Number.isFinite(s) || (stdevs && !stdevs.every(Number.isFinite))) {
        throw new Error('invalid data: must have a finite variance for PCA')
    }
    return s
}


//takeVaried, 只取各列之值不全相同之欄(僅1列時各欄皆屬全相同); 全部欄皆取者回傳data本身
//  全相同之欄置中後恆為0, 不影響任何成分; 縮放時其標準偏差為0無法作除數, ml-pca對之拋錯
function takeVaried(data) {
    let cols = []
    for (let j = 0; j < data[0].length; j++) {
        if (data.some((row) => row[j] !== data[0][j])) {
            cols.push(j)
        }
    }
    return cols.length === data[0].length ? data : data.map((row) => cols.map((j) => row[j]))
}


//takeScores, 取各列得分之前nEff個成分, 其後補0至nComp個
function takeScores(scores, nEff, nComp) {
    return scores.map((row) => {
        let r = new Array(nComp).fill(0)
        for (let j = 0; j < nEff; j++) {
            r[j] = row[j]
        }
        return r
    })
}


//WPCAMat, 以ml-pca之NIPALS求主成分得分(n列 × nCompNIPALS欄); 只包裝ml-pca, 不自寫分解
//  滿秩(各成分皆有效)時即NIPALS之結果; 秩少於nCompNIPALS時, 多出之成分記0;
//  秩未用盡而NIPALS中斷者(其起始向量取殘差之首欄, 該欄已被前面之成分解釋完即無法起始, 如各欄恰不相關、首欄為常數而不縮放), 改用ml-pca之SVD之成分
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

    //varied, 各列之值不全相同之欄
    let varied = takeVaried(data)

    //check, 各列皆相同(含僅1列): 置中後恆為0, 各成分之得分為0
    if (varied[0].length === 0) {
        return takeScores(data, 0, nCompNIPALS)
    }

    //mat, 縮放時略去全相同之欄; 不縮放時該等欄不影響結果, 照用全部欄
    let mat = scale ? varied : data

    //pca, NIPALS
    let pca = new PCA(mat, { method: 'NIPALS', scale, nCompNIPALS })

    //tol, 有效成分之平方和之門檻
    let tol = RANK_EPS * sumSquares(mat, pca.toJSON())

    //nGood, NIPALS自第1個起連續有效之成分數(平方和為NaN者亦為無效)
    let ss = pca.getEigenvalues()
    let nGood = 0
    while (nGood < nCompNIPALS && ss[nGood] > tol) {
        nGood++
    }

    //全部有效(滿秩), 直接採用
    if (nGood === nCompNIPALS) {
        return pca.predict(mat).toJSON()
    }

    //rank, 以SVD求秩(其特徵值為平方和除以列數減1)
    let svd = new PCA(mat, { method: 'SVD', scale })
    let rank = svd.getEigenvalues().filter((v) => v * (mat.length - 1) > tol).length

    //秩未用盡而NIPALS中斷: 改用SVD之成分
    if (rank > nGood) {
        return takeScores(svd.predict(mat).toJSON(), Math.min(rank, nCompNIPALS), nCompNIPALS)
    }

    //秩已用盡: 其後之成分記0
    return takeScores(pca.predict(mat).toJSON(), nGood, nCompNIPALS)
}

export default WPCAMat
