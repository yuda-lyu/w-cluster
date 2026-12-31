import checkMat from './WClusterCheckMat.mjs'
import WPCAMat from './WPCAMat.mjs'
import WClusterCore from './WClusterCore.mjs'


/**
 * 數據主成分分析(Principal Component Analysis, PCA)
 *
 * @param {Array} data 輸入數據陣列，須為非空之數值矩陣：各列為陣列或型別陣列(須非空且與首列等長)，各格須為有效數字(有限數字，或去頭尾空白後為十進位寫法之數字字串如'12.5'、'1e3'，以wsemi isenum判定，檢測通過後轉為數字使用)；data非陣列或為空陣列則reject，訊息為data is not eff. array；某列非陣列或型別陣列、首列為空、列長與首列不同、某格非有效數字(null、undefined、布林、NaN、±Infinity、'0x10'、'Infinity'、'-'等)則reject，訊息為invalid data[i]: must be an array、invalid data[0]: must be a non-empty array、invalid data[i]: must have the same length as data[0]、invalid data[i][j]: must be a valid number(只帶位置不帶輸入值，僅1列之data亦同)；與WCluster.cluster之純數據陣列(mat)共用同一檢測入口，每格只讀一次，輸入不被改寫
 * @param {Object} [opt={}] 輸入設定物件，預設{}；須為一般物件(原型為Object.prototype或null)，只讀其自有屬性且每鍵只讀一次，讀取拋錯之鍵視為未提供；opt為undefined、null或非一般物件(陣列、函數、類別實例、Date、已撤銷之Proxy等)時整份視為未提供(各鍵取預設，不報錯)；opt.debug恰為true時，各鍵給了非預期之輸入另經opt.funLog(函數，未給則console.warn)輸出警告(不含輸入值)
 * @param {Boolean} [opt.scale=true] 輸入是否對數據正規化(各欄減平均後除以標準偏差)布林值，預設true；某欄各列之值皆相同者不影響結果(縮放時略去該欄)；為true而某欄各列之差小至平方後為0(約小於1e-162)則reject，訊息為Cannot scale the dataset (standard deviation is zero at index 欄序
 * @param {Number} [opt.nCompNIPALS=2] 輸入指定降維的維度正整數(數字或數字字串，轉換後使用)，不能超過數據的維度(各列有效元素數量，超過則reject，訊息為invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data，D為數據維度，不含輸入值)，預設2，故資料只有一欄時(不論幾列)須給1；給了而無效(0、負數、非整數如1.5、非數字字串、Infinity、NaN、布林等)視為未提供而取預設2，不報錯(opt.debug恰為true時另經opt.funLog警告，不含輸入值)
 * @return {Promise} 回傳Promise，resolve回傳指定維數數值的陣列，reject回傳錯誤訊息；數據之秩少於nCompNIPALS時(如兩欄完全相關、列數不大於nCompNIPALS)，多出之成分之值為0，不報錯；成分是否有效以其平方和相對於(置中與正規化後之)數據之平方和判定，門檻為Number.EPSILON(即相對大小約1.5e-8)；數據僅1列或各列皆相同時各值為0；數據之變異超過浮點可表示範圍(約為值之差大於1e154)則reject，訊息為invalid data: must have a finite variance for PCA
 * @example
 *
 * let mat = [
 *     [40, 50, 60],
 *     [50, 70, 60],
 *     [80, 70, 90],
 *     [50, 60, 80]
 * ]
 * let resMat = await WCluster.PCA(mat, { nCompNIPALS: 2 })
 * console.log(resMat)
 */
async function PCA(data, opt = {}) {

    //checkMat, 數值矩陣之單一入口(與WCluster.cluster之mat路徑共用): 檢測並轉值, 無效即拒
    let mat = checkMat(data)

    return WPCAMat(mat, opt)
}


/**
 * 針對數據陣列做分群
 *
 * @param {Array} data 輸入數據陣列，可輸入純數據陣列(mat)或物件陣列(ltdt)；物件陣列時只取「有效欄位」：每一列皆有該欄(自有可列舉欄位，欄名可為任意字串，含length)且各列之值皆為有效數字(有限數字，或去頭尾空白後為十進位寫法之數字字串如'12.5'、'1e3'，以wsemi isenum判定，檢測通過後轉為數字使用)；欄中任一列缺該欄、或值為null、undefined、布林、NaN、±Infinity、'0x10'、'Infinity'、'-'等標記字串者整欄略過(與該列為第幾列無關，各列欄集合不一致時只取各列皆有之數值欄，不補值)，其餘欄位(如名稱欄)不參與分群；無任何有效欄位(含任一列為空物件)則reject，訊息為data has no effective numeric column；純數據陣列(mat)之各列須為非空陣列(不收型別陣列)且與首列等長，各格須為有效數字(同上之判定與轉值，與WCluster.PCA共用同一檢測入口，所有mode與usePCA之組合皆同)，不符則reject，訊息為invalid data[0]: must be a non-empty array、invalid data[i]: must have the same length as data[0]、invalid data[i][j]: must be a valid number(只帶位置不帶輸入值，僅1列之data亦同)；data非陣列或為空陣列則reject，訊息為data is not eff. array；各列須同為陣列或同為物件，不同種或含其他種類之列則reject，訊息為data is not of the same type(僅1列而該列非陣列亦非物件者為invalid data[0]: must be an array)；每格只讀一次，輸入不被改寫；各列於呼叫當下取定，其後對data(外層陣列)之替換、刪除、增加不影響結果，gltdt為呼叫當下之使用者原列(同一參照，不複製)；打包列(phiBitset、jaccardBitset產出之data，各列為數字陣列)照常使用
 * @param {Object} [opt={}] 輸入設定物件，預設{}；須為一般物件(原型為Object.prototype或null)，只讀其自有屬性且每鍵只讀一次；opt為undefined、null視為未提供，為非一般物件(陣列、函數、類別實例、Date、已撤銷之Proxy等)則reject，訊息為invalid opt: must be a readable object(因有kNumber、seed、mode、usePCA、funDist五個給了而無效即拒之鍵)；這五鍵之外之鍵讀取拋錯(存取器拋錯)或給了非預期之輸入視為未提供，取預設；這五鍵讀取拋錯亦reject(訊息同各鍵給了而無效，不含輸入值)；opt.debug恰為true時，各鍵給了非預期之輸入另經opt.funLog(函數，未給則console.warn)輸出警告(不含輸入值，同鍵每個行程一次)
 * @param {Number} [opt.kNumber=2] 輸入指定分群數整數(數字或數字字串)，須為1至數據列數，預設2(不因數據列數而改；數據僅1列時，mode為'k-means'、'k-medoids'者須明給1，'e-means'於未給時以列數為上限故不必明給)；mode為'k-medoids'且useMethod為'simple'者須小於數據列數(等於則reject)；給了而無效(非整數、超出範圍、BigInt、包裝物件等)則reject，訊息為invalid opt.kNumber: must be an integer from 1 to the number of data rows；undefined、null視為未提供
 * @param {Number} [opt.nCompNIPALS=2] 輸入指定降維的維度正整數(數字或數字字串，轉換後使用)，僅於usePCA為true時生效，不能超過數據的維度(各列有效元素數量，超過則reject，訊息為invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[D] of data，D為數據維度，不含輸入值)，預設2，故資料只有一欄時(不論幾列)須給1或改以usePCA為false；給了而無效(0、負數、非整數如1.5、非數字字串、Infinity、NaN、布林等)視為未提供而取預設2，不報錯(opt.debug恰為true時另經opt.funLog警告，不含輸入值)
 * @param {String} [opt.mode='k-medoids'] 輸入分群方法字串，可為'k-means'、'k-medoids'、'e-means'，給了而無效(非此三值之字串、非字串等)則reject，訊息為invalid opt.mode: must be one of 'k-medoids', 'k-means', 'e-means'，不改用預設，undefined、null視為未提供；k-means受初始隨機群中心影響較大，e-means為論文(Bessa et al., arXiv:2611.09501)之EMA小批次k-means(純JavaScript、僅用CPU、單執行緒，批次大小與步長依論文縮放律自動決定、無需調參，群數大且資料量大時以較少之走訪次數達到相近或較低之誤差，詳見README之評測)，預設'k-medoids'；'k-medoids'須建立全部列對之距離，記憶體與時間隨列數之平方成長(距離矩陣為8·n²位元組，n為10,000時約0.8GB)，列數多者改用'e-means'，或用抽樣版之claraMedoids(src/claraMedoids.mjs)
 * @param {Boolean} [opt.usePCA=true] 輸入分群前是否先對數據做PCA降維布林值，預設true，給了而無效(非布林，含字串'false'、數字0等)則reject，訊息為invalid opt.usePCA: must be a boolean，不改用預設，undefined、null視為未提供；若使用自訂非歐距離(如Jaccard對二元向量)應設為false，以保留原始數據語意
 * @param {Function} [opt.funDist] 輸入自訂距離函數，函數接收兩數據陣列(t1,t2)並回傳兩者距離數值(usePCA為false時，t1、t2為檢測轉值後之數字陣列，非使用者原列)，須對稱(不檢查，不對稱時結果無意義)，回傳值須為非負之有限數(number)，否則reject，訊息為invalid funDist(i, j): must return a non-negative finite number(i、j為該兩列之索引，不帶回傳值，兩種useMethod皆同；計算捨入可能得到極小負值者請自行以Math.max(0, d)處理)，全部列對之距離之總和亦須為有限數，否則reject，訊息為invalid funDist: must return distances whose sum is finite，僅於mode為'k-medoids'時生效，未提供(undefined、null)時底層採用歐氏(euclidean)距離(數據之值過大而距離溢位則reject，訊息為invalid data: must give distances whose sum is finite)；給了而非函數則於所有mode皆reject，訊息為invalid opt.funDist: must be a function，不改用預設
 * @param {String} [opt.useMethod='fasterPAM'] 輸入k-medoids分群後端字串，僅於mode為'k-medoids'時生效，'simple'為npm套件'k-medoids'(樸素PAM，kNumber須小於數據列數，否則reject，訊息為invalid opt.kNumber: must be less than the number of data rows when opt.useMethod is 'simple')，'fasterPAM'為內建./src/k-medoids之矩陣式FasterPAM(大數據較快)，預設'fasterPAM'
 * @param {Number} [opt.seed] 輸入隨機初始化種子安全整數(數字或數字字串，轉換後使用)，僅於mode為'k-means'或'e-means'時生效(k-medoids不使用亦不讀取)，給定則分群結果可重現，未提供(undefined、null)時為隨機初始化；給了而無效(非安全整數、BigInt、包裝物件等)則reject，訊息為invalid opt.seed: must be a safe integer，不會改為隨機初始化
 * @param {Number} [opt.nEpochs=5] 輸入走訪次數(對全部數據之走訪次數，可為小數，如2.6)，僅於mode為'e-means'時生效，須為大於0且不超過1000之數值或數字字串，非預期之輸入視為未提供，預設5；小於1且換算之列數捨入為0者至少走訪1列
 * @param {Number} [opt.batchSize] 輸入小批次大小正整數，僅於mode為'e-means'時生效，未提供(或非預期之輸入)時依論文縮放律決定
 * @param {Number} [opt.alpha0] 輸入初始EMA步長，須為大於0且不超過1之數值，僅於mode為'e-means'時生效，未提供(或非預期之輸入)時依論文縮放律決定
 * @param {String} [opt.batchLaw='auto'] 輸入批次大小之縮放律字串，可為'auto'、'throughput'、'quality'，僅於mode為'e-means'且未提供batchSize時生效，'auto'於維度不大於16時用'quality'(批次約小8倍、更新次數較多)，否則用'throughput'，預設'auto'；維度為降維後者，usePCA為true(預設)時即nCompNIPALS(預設2)，故全部取預設時為'quality'
 * @param {Number} [opt.unusedThreshold] 輸入群復活門檻(質量低於平均質量之此比例之群視為未使用而以分裂其他群復活)，0為不復活，僅於mode為'e-means'時生效，未提供時維度不大於2為0、否則為0.1；維度為降維後者，usePCA為true(預設)時即nCompNIPALS(預設2)，故全部取預設時不復活
 * @param {String} [opt.init='random'] 輸入e-means之初始中心選取方式字串，可為'random'(論文作法，不放回隨機取k列)或'k-means++'(貪婪k-means++，每個新中心自2+floor(ln k)個依D^2抽取之候選中取使總平方距離最小者)，其餘值視為未提供，僅於mode為'e-means'時生效，預設'random'；'k-means++'於群分離明顯之混合資料(尤其資料列數不大或k不小)較不易落入局部解(評測見README)，代價是初始化需約2+ln k個走訪之距離計算(評測之預設nEpochs為5時，總CPU時間約為隨機初始化之2.5~4倍，約為評測對照組Lloyd k-means 25次走訪(隨機初始化)之0.65~0.85倍，詳見README)
 * @return {Promise} 回傳Promise，resolve回傳分群後結果物件，keys代表分群有使用到的欄位，ginds代表分群後的指標陣列，gltdt代表分群後的物件陣列，gmat代表分群後的數據陣列(usePCA為true時為PCA降維後數據，可例如取最左2欄代表x,y繪製二維分佈圖；usePCA為false時為原始數據；物件陣列時為各有效欄位轉為數字後之數據)，reject回傳錯誤訊息；純數據陣列(mat)各格須為有效數字(見data，所有mode與usePCA之組合皆同)，否則reject，訊息如invalid data[1][2]: must be a valid number(只帶位置不帶輸入值)；mode為'e-means'時使用者所給之各格(PCA之前之原始值，usePCA為true或false皆同；物件陣列時為各有效欄位之值)絕對值另須不大於1e100，否則reject，訊息為invalid data[i][j]: must be a valid number with absolute value at most 1e100(物件陣列時j為該欄於keys之序)；kNumber非1至數據長度之整數(數字或數字字串)、seed非安全整數時reject(給了而無效即拒，不改用預設)，其他e-means選項非預期之輸入視為未提供；ginds依群編號排列且不含空群，nEpochs不小於1時各群之中心為該群成員之平均(論文演算法1收尾步驟)；純數據陣列(mat)內之數字字串經檢測後轉為數字使用(usePCA為true或false皆然，gmat為數字；gltdt為使用者原列，不轉值)
 * @example
 *
 * let mat = [
 *     [40, 50, 60],
 *     [50, 70, 60],
 *     [80, 70, 90],
 *     [50, 60, 80]
 * ]
 * let res = await WCluster.cluster(mat, { mode: 'k-medoids', kNumber: 2, nCompNIPALS: 2 })
 * console.log(res.ginds)
 *
 * let resE = await WCluster.cluster(mat, { mode: 'e-means', kNumber: 2, nCompNIPALS: 2, seed: 0 })
 * console.log(resE.ginds)
 * // => [ [ 1, 2, 3 ], [ 0 ] ]
 *
 * //init: e-means預設為隨機初始化(論文作法)，群分離明顯之資料可能落入局部解(此例seed為1時一群含兩個中心)；init為'k-means++'時改用貪婪k-means++
 * let rows = []
 * for (let i = 0; i < 300; i++) {
 *     let g = i % 3
 *     rows.push([g * 10 + (i % 7) * 0.1, g * -5 + (i % 11) * 0.05, (i % 13) * 0.02 + g])
 * }
 * let resR = await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1 })
 * console.log(resR.ginds.map((g) => g.length))
 * // => [ 200, 48, 52 ]
 * let resK = await WCluster.cluster(rows, { mode: 'e-means', kNumber: 3, seed: 1, init: 'k-means++' })
 * console.log(resK.ginds.map((g) => g.length))
 * // => [ 100, 100, 100 ]
 */
async function cluster(data, opt = {}) {
    try {
        return await WClusterCore(data, opt)
    }
    catch (err) {
        return Promise.reject(err)
    }
}


/**
 * 數據主成份分析與分群
 *
 * @return {Object} 回傳物件，其內有PCA與cluster函式，PCA為主成份分析，cluster為分群分析
 * @example
 *
 * async function testPCA() {
 *
 *     let mat = [
 *         [40, 50, 60],
 *         [50, 70, 60],
 *         [80, 70, 90],
 *         [50, 60, 80]
 *     ]
 *     console.log('mat', mat)
 *     // => mat [ [ 40, 50, 60 ], [ 50, 70, 60 ], [ 80, 70, 90 ], [ 50, 60, 80 ] ]
 *
 *     let resMat = await WCluster.PCA(mat, { nCompNIPALS: 2 })
 *     console.log(resMat)
 *     // => [
 *     //   [ -1.704002697669786, 0.43087564048799354 ],
 *     //   [ -0.2509699164590232, -1.1519035967558147 ],
 *     //   [ 1.9913098008410954, 0.23244503334983269 ],
 *     //   [ -0.03633718671228592, 0.48858292291798827 ]
 *     // ]
 *
 *     let mat2 = [
 *         [1040, 50, 60],
 *         [1050, 70, 60],
 *         [1080, 70, 90],
 *         [1050, 60, 80]
 *     ]
 *     console.log('mat2', mat2)
 *     // => mat [ [ 1040, 50, 60 ], [ 1050, 70, 60 ], [ 1080, 70, 90 ], [ 1050, 60, 80 ] ]
 *
 *     let resMat2 = await WCluster.PCA(mat2, { nCompNIPALS: 2 })
 *     console.log(resMat2)
 *     // => [
 *     //   [ -1.704002697669786, 0.43087564048799354 ],
 *     //   [ -0.2509699164590232, -1.1519035967558147 ],
 *     //   [ 1.9913098008410954, 0.23244503334983269 ],
 *     //   [ -0.03633718671228592, 0.48858292291798827 ]
 *     // ]
 *
 *     let mat3 = [
 *         [11040, 50, 60],
 *         [13050, 70, 60],
 *         [15080, 70, 90],
 *         [17050, 60, 80]
 *     ]
 *     console.log('mat3', mat3)
 *     // => mat [ [ 11040, 50, 60 ], [ 13050, 70, 60 ], [ 15080, 70, 90 ], [ 17050, 60, 80 ] ]
 *
 *     let resMat3 = await WCluster.PCA(mat3, { nCompNIPALS: 2 })
 *     console.log(resMat3)
 *     // => [
 *     //   [ -1.8599655569892897, 0.4908764271508211 ],
 *     //   [ -0.3950941652793108, -1.0977355294143445 ],
 *     //   [ 1.3430199944041517, -0.17213692267477554 ],
 *     //   [ 0.912039727864449, 0.778996024938299 ]
 *     // ]
 *
 * }
 * testPCA()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 * async function testCluster() {
 *     let mode = 'k-medoids'
 *
 *     let mat = [
 *         [40, 50, 60],
 *         [50, 70, 60],
 *         [80, 70, 90],
 *         [50, 60, 80]
 *     ]
 *     console.log('mat', mat)
 *     // => mat [ [ 40, 50, 60 ], [ 50, 70, 60 ], [ 80, 70, 90 ], [ 50, 60, 80 ] ]
 *
 *     let resMat = await WCluster.cluster(mat, { mode, kNumber: 2, nCompNIPALS: 2 })
 *     console.log(JSON.stringify(resMat, null, 2))
 *     // => {
 *     //   "keys": null,
 *     //   "ginds": [
 *     //     [ 0, 1, 3 ],
 *     //     [ 2 ]
 *     //   ],
 *     //   "gmat": [
 *     //     [
 *     //       [ -1.704002697669786, 0.43087564048799354 ],
 *     //       [ -0.2509699164590232, -1.1519035967558147 ],
 *     //       [ -0.03633718671228592, 0.48858292291798827 ]
 *     //     ],
 *     //     [
 *     //       [ 1.9913098008410954, 0.23244503334983269 ]
 *     //     ]
 *     //   ],
 *     //   "gltdt": [
 *     //     [
 *     //       [ 40, 50, 60 ],
 *     //       [ 50, 70, 60 ],
 *     //       [ 50, 60, 80 ]
 *     //     ],
 *     //     [
 *     //       [ 80, 70, 90 ]
 *     //     ]
 *     //   ]
 *     // }
 *
 *     let mat2 = [
 *         [1040, 50, 60],
 *         [1050, 70, 60],
 *         [1080, 70, 90],
 *         [1050, 60, 80]
 *     ]
 *     console.log('mat2', mat2)
 *     // => mat [ [ 1040, 50, 60 ], [ 1050, 70, 60 ], [ 1080, 70, 90 ], [ 1050, 60, 80 ] ]
 *
 *     let resMat2 = await WCluster.cluster(mat2, { mode, kNumber: 2, nCompNIPALS: 2 })
 *     console.log(JSON.stringify(resMat2, null, 2))
 *     // => {
 *     //   "keys": null,
 *     //   "ginds": [
 *     //     [ 0, 1, 3 ],
 *     //     [ 2 ]
 *     //   ],
 *     //   "gmat": [
 *     //     [
 *     //       [ -1.704002697669786, 0.43087564048799354 ],
 *     //       [ -0.2509699164590232, -1.1519035967558147 ],
 *     //       [ -0.03633718671228592, 0.48858292291798827 ]
 *     //     ],
 *     //     [
 *     //       [ 1.9913098008410954, 0.23244503334983269 ]
 *     //     ]
 *     //   ],
 *     //   "gltdt": [
 *     //     [
 *     //       [ 1040, 50, 60 ],
 *     //       [ 1050, 70, 60 ],
 *     //       [ 1050, 60, 80 ]
 *     //     ],
 *     //     [
 *     //       [ 1080, 70, 90 ]
 *     //     ]
 *     //   ]
 *     // }
 *
 *     let mat3 = [
 *         [11040, 50, 60],
 *         [13050, 70, 60],
 *         [15080, 70, 90],
 *         [17050, 60, 80]
 *     ]
 *     console.log('mat3', mat3)
 *     // => mat [ [ 11040, 50, 60 ], [ 13050, 70, 60 ], [ 15080, 70, 90 ], [ 17050, 60, 80 ] ]
 *
 *     let resMat3 = await WCluster.cluster(mat3, { mode, kNumber: 2, nCompNIPALS: 2 })
 *     console.log(JSON.stringify(resMat3, null, 2))
 *     // => {
 *     //   "keys": null,
 *     //   "ginds": [
 *     //     [ 1, 2, 3 ],
 *     //     [ 0 ]
 *     //   ],
 *     //   "gmat": [
 *     //     [
 *     //       [ -0.3950941652793108, -1.0977355294143445 ],
 *     //       [ 1.3430199944041517, -0.17213692267477554 ],
 *     //       [ 0.912039727864449, 0.778996024938299 ]
 *     //     ],
 *     //     [
 *     //       [ -1.8599655569892897, 0.4908764271508211 ]
 *     //     ]
 *     //   ],
 *     //   "gltdt": [
 *     //     [
 *     //       [ 13050, 70, 60 ],
 *     //       [ 15080, 70, 90 ],
 *     //       [ 17050, 60, 80 ]
 *     //     ],
 *     //     [
 *     //       [ 11040, 50, 60 ]
 *     //     ]
 *     //   ]
 *     // }
 *
 *     let ltdt = [
 *         { name: 'Cameron', a: 40, b: 50, c: 60 },
 *         { name: 'Buckley', a: 50, b: 70, c: 60 },
 *         { name: 'Paul', a: 80, b: 70, c: 90 },
 *         { name: 'Fawcett', a: 50, b: 60, c: 80 },
 *     ]
 *     console.log('ltdt', ltdt)
 *     // => ltdt [
 *     //     { name: 'Cameron', a: 40, b: 50, c: 60 },
 *     //     { name: 'Buckley', a: 50, b: 70, c: 60 },
 *     //     { name: 'Paul', a: 80, b: 70, c: 90 },
 *     //     { name: 'Fawcett', a: 50, b: 60, c: 80 }
 *     // ]
 *
 *     let resLtdt = await WCluster.cluster(ltdt, { mode, kNumber: 2, nCompNIPALS: 2 })
 *     console.log(JSON.stringify(resLtdt, null, 2))
 *     // => {
 *     //   "keys": [ "a", "b", "c" ],
 *     //   "ginds": [
 *     //     [ 0, 1, 3 ],
 *     //     [ 2 ]
 *     //   ],
 *     //   "gmat": [
 *     //     [
 *     //       [ -1.704002697669786, 0.43087564048799354 ],
 *     //       [ -0.2509699164590232, -1.1519035967558147 ],
 *     //       [ -0.03633718671228592, 0.48858292291798827 ]
 *     //     ],
 *     //     [
 *     //       [ 1.9913098008410954, 0.23244503334983269 ]
 *     //     ]
 *     //   ],
 *     //   "gltdt": [
 *     //     [
 *     //       { "name": "Cameron", "a": 40, "b": 50, "c": 60 },
 *     //       { "name": "Buckley", "a": 50, "b": 70, "c": 60 },
 *     //       { "name": "Fawcett", "a": 50, "b": 60, "c": 80 }
 *     //     ],
 *     //     [
 *     //       { "name": "Paul", "a": 80, "b": 70, "c": 90 }
 *     //     ]
 *     //   ]
 *     // }
 *
 * }
 * testCluster()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
let WCluster = {
    PCA,
    cluster,
}


export default WCluster
