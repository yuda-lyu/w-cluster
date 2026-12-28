# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.

## 2026-11-17 新增e-means(移植Faiss contrib/e_means)

### 移植與演算法

- 論文HTML版標題為「e-means: outperforming k-means (in one-tenth the epochs)」,Faiss程式內引用之標題則為「E-Means: Scaling Laws for Mini-Batch K-Means」,兩者同一arXiv編號(2611.09501); 引用以編號為準.
- 參考實作之批次/步長縮放律係數與論文表2四捨五入後一致(`base.py` 之 `_BATCH_LAWS`、`_ALPHA_LAW`); 參考實作註解自述與表2係數略有不同,以參考實作為準.
- `base.py` 之 `_AUTO_QUALITY_MAX_D=16`(d<=16用quality律,批次小8倍)與 `_NO_REVIVAL_MAX_D=2`(d<=2不復活)為論文本文未載之經驗規則.
- 論文演算法1之質量初值1e-10,參考實作因FP32改用2^-16; Float64下取論文值即可.
- 每批次若重算全部中心範數、清零全部群之和(O(k*d)),在批次小(quality律)時額外成本可超過指派成本; 改為只更新被指派之群後,每走訪CPU成本降至Lloyd之1.03~1.2倍(計算量大之設定).
- `splitClusters`: 捐贈群抽樣為指數競賽(key = log w - log(-log u)),每次檢查對全部k群各抽一個均勻亂數; 零向量之兩子中心須以nextafter分開(否則距離永遠平手).

### 評測與計時

- 單執行緒JS最近中心核心(dot技巧、4中心暫存器分塊)約1.8 Gmac/s(i7-12700,低優先序); 簡單之ml-kmeans陣列迴圈約同速,故以共用核心作對照組不會使對照組偏慢(同初始中心時其最終誤差與本庫Lloyd逐位相同).
- `process.cpuUsage` 於Windows解析度約15ms,且含V8背景執行緒(編譯、回收); 低於約100ms之CPU計時誤差大,傾向高估短跑之耗時. 比值以「平均之比」而非「比之平均」,並以牆鐘交叉核對.
- 評估用之指派(訓練/測試誤差)須排除在計時之外; 評估前 `global.gc()` 以免回收落入計時.
- 評測依設定拆開依序執行(每設定一次,低優先序、經測試鎖),總耗時約22分鐘(11設定,5~8 seeds); 評測期間不宜同時跑其他測試(會被鎖排隊,且影響計時).
- 各手臂記憶體以獨立子行程量測 `maxRSS`; ml-kmeans預設路徑(陣列之陣列+自帶k-means++)峰值遠高於typed array實作.

### 結果判讀(避免過度宣稱)

- 「達Lloyd@25誤差所需走訪」取自T網格之最小值,網格下限(T=1)已達標者比值為下限(>=25倍).
- 最終誤差之改善幅度小(多數設定<1%~2%); 大幅減少者是「達到相同誤差所需之走訪」. 分離型混合資料之改善主要來自群復活(消融: 不復活則反而比Lloyd@25高),無結構低維資料則來自EMA與餘弦步長本身.
- 隨機初始化(e-means與Lloyd同)於小k且群分離之資料易落入「一群含兩中心、另兩群共用一中心」之局部極小,復活只救死群、不救合併群; k-means++初始化可避開,e-means之論文主張「常優於k-means++」於此類合成資料不成立.
- e-means之誤差隨走訪次數「非嚴格單調」(T=10可能略差於T=5,批次與步長隨T重新決定),單元測試只斷言「T=2/3低於T=1」之均值趨勢.

### 測試設計

- 測試用之合成高斯資料: 中心與點須用獨立亂數流,否則「另抽之測試集」與訓練集前段逐筆相同(曾踩到).
- 以 `JSON.stringify` 組斷言訊息遇BigInt會拋錯,改用 `util.inspect`.
- 變異證明: 把 `src/` 複製到 `test/_tmp/mut-eMeans/<變異id>/src`,單點改字串後以同一測試檔跑mocha(cwd在該夾,模組解析會往上找到repo之node_modules,不需連結); 工具入庫為 `test/tools/mutate-eMeans.mjs`,45項變異皆被殺. 平手規則(`<` 改 `<=`)需逐位置(4個一組之各位置、組與尾段)之資料才殺得掉. 變異片段為源碼逐字,改源碼後須同步更新(SKIP即為片段失效).
- 第一輪之變異(30餘項)全被殺,但外審另找出5個仍綠之變異(無效k預設改1、未走訪列補指派、復活週期、捐贈權重、指定初始列): 弱斷言(只驗群數<=2、只驗覆蓋全部列、只驗「與預設不同」)是主因,改為驗確切值或以統計檢定(捐贈入選比約1:3)後才殺得掉. 自己寫之變異清單會偏向自己想到之點,外審之獨立變異有價值.
- 以 `3.7`、`'0x3'`、`new Number(3)`、BigInt、getter拋錯、Date當opt等「非預期型別」對照規格逐鍵實測(輸入空間表),比只測幾個代表值更能找出漏網. 另一類易漏者: 共用前處理(`WClusterCore` 之 `isnum`/`cint`、PCA)先於新檢測執行,新檢測看到的是已被轉換之值,須由Core轉傳原始輸入(`kNumberRaw`).
- 距離以 `|c|^2 - 2x·c` 比較時,資料偏移量遠大於分散度(如 [1e8, 1e8+1])會抵銷全部有效位數而選錯最近中心(核心層仍如此,API層以置中緩解); 資料元素絕對值亦須設上限(1e100),否則平方與各群之和可溢位成 Infinity/NaN 而靜默得到錯誤分群.

## 2026-11-17 e-means之初始化選項(k-means++)之評估與添加

### 評估(事先定判準, 依實測判定)

- 先把判準與門檻寫死再看數據(品質: 平均差大於合併標準差; 不劣化; 成本: 含初始化之距離次數與CPU時間不高於Lloyd(隨機)@25之0.5倍): 數據出來後CPU比(0.65~0.85)未達門檻, 如實判「部分成立」而不調門檻. 距離次數比(0.34~0.48)與CPU比差一截, 因貪婪k-means++之距離迴圈(逐元素相減平方,無dot技巧與分塊)每次距離計算之CPU時間為Lloyd之1.8~2.7倍; 評測腳本須量初始化之CPU/牆鐘, 不能只計距離次數.
- 初始化只算一次、其成本加到各T之手臂(同seed同初始中心), 隨機初始化之取列耗時則含在本體內; 另量 e-means(隨機)T=10、T=25 與 k-means++ 之同CPU預算比較: 分離型資料6組中5組, 隨機T=25(CPU為k-means++ T=1.4之1.4~2.4倍)仍較差, 即局部解(合併群)不能以多走訪補回; 無結構與重疊資料則多走訪較佳.
- 局部解之量化須用夠多seed之小資料(300列3群: 200 seed, 隨機初始化 e-means 約31%、Lloyd 隨機約36%落入「一群含兩中心、另兩群共用一中心」); 大資料5個seed只夠看出「差達合併sd之數倍且各seed皆較佳」之顯著項(d=64, k=256), 差異小者(k=8, n/k很大之低維)seed不足以判定, 報告以「雜訊內」處理而不宣稱有效或無效.
- 即使k-means++起算, T=2.6 於500列4群(d=5)仍有16%之分群與真值不同(隨機為37%, 預設T=5為0%): 小n時批次極小(quality律), 較少走訪之EMA步長可能把中心拉離; 故文件上「k-means++」不宜寫成保證.
- 以 `WCluster.cluster` 逐seed核對評測流程(PCA→置中→emeans)之結果須與API逐位相同(`apiMismatch=0`), 否則評測量到的不是出貨之東西; 評測先以 `initCentroids` 接入同函數, 實作後同一測試(`init='k-means++'` 等同傳入 `initKMeansPP` 之結果)證明等價.

### 實作與測試

- `initKMeansPP` 自 `WClusterLloyd.mjs` 移到 `WClusterUtil.mjs`(與 `initRows`、`pickRows` 同處, 生產路徑不依賴「僅供評測」之Lloyd檔), Lloyd再匯出, 既有匯入路徑與輸出不變(前後對拍540項逐位相同; 對拍之基準以 `git archive HEAD src` 解到 `./tmp/`, 不 stash/checkout).
- 對拍腳本之陷阱: `await import()` 回傳模組命名空間, 預設匯出在 `.default`(`WCluster.default.cluster`); 漏寫時兩邊皆拋「X is not a function」, 字串不同而被判為差異(或兩邊皆錯而被判為相同), 須另印「結果為ERR」之警示.
- 修前紅: 先寫測試再跑未改之 `src`, 9案新測試中6案紅(parseOpt/recipe回報init/k-means++初始中心/其餘步驟與dist/API品質等), 3案為不變式或鑑別力待變異證明者(優先序、邊界、可重現)修前即綠; 變異證明再逐一確認其鑑別力(M46優先序、M47 seed、M48 stats皆被殺).
- 變異證明揭露之缺口: k-means++ 之D^2比例抽樣(`target = rng.random() * acc` 改為 `rng.random()`)與Lloyd之 `init: 'kmeans++'` 分支原本無測試而倖存; 前者因測試資料排列使「第一個累積和超過target之列」碰巧落在不同群而仍得到正確分群, 補一案三群(20/50/50點, 一維)之統計檢定(第一中心在0或1之群時第二中心在3之群之比例>=90%, 理論約99%)才殺得掉; 後者補 `lloyd init:'kmeans++'` 以同seed之 `initKMeansPP` 為初始中心且距離次數含初始化之案.
- 外審(agy Hydrogen, 2026-11-17)補出之3個倖存變異(皆屬原測試盲點): `initKMeansPP` 之首個中心改為固定第0列、`acc <= 0`(全部點已與某中心重合)分支關閉、距離平方和溢位為Infinity使 `bestRow` 維持-1而寫入NaN中心. 前兩者因測試以同一被變異函數自比、或資料碰巧使分支結果相同而倖存; 補「首個中心之分布(1D三群20/50/50, 取k=1)」「[0,0,10,10]取3個中心時第3個中心於0與10皆出現」之統計式案與 M57~M59. 教訓: 自寫變異清單偏向自己想到之點, 外審之獨立變異再度有價值; 以同一函數自比之斷言(`WUtil.initKMeansPP === initKMeansPP`、`r.init` 等於 `initKMeansPP(...)`)不能證明該函數本身正確, 須另有獨立算式或統計斷言.
- 外審另指出評測報告之誤導: 「同CPU預算」表之 T=25 欄取自另次 `evalRun.mjs` 執行, seed數(5~8)少於本評測(8~24), 平均不同批; 改為只取共同之前N個seed逐seed對應, 欄內註明seed數與「另次執行、機器負載未必相同」, 並重算結論中之差距(高3.1%~8.6%, 原誤取全部seed為4.5%~8.6%). 跨兩次執行拼表時須列出各欄之seed數與來源.
- `recipe.init` 為 `opt.init` 解析後之值, 另給 `initRows`/`initCentroids` 時 `recipe.init` 仍回報 `'k-means++'`(實際初始中心以回傳之 `init` 欄為準); 於JSDoc明訂, 未改成回報實際來源(recipe由 `resolveRecipe` 於不知 `initRows`/`initCentroids` 時決定).
- 工具陷阱: 主控守門禁用 `>`/`>>` 重導向與 `sed -i`, 背景長任務改以 node 驅動腳本(`spawnSync` 各設定依序經 quiet-run 取鎖, 由腳本以 `fs.appendFileSync` 寫log)啟動 `nohup node ... > /dev/null 2>&1 &`; 驅動腳本放 `./tmp/`, 結案清除. `evalReport.mjs` 讀 `results/*.json` 時須略過 `init-` 前綴之結果檔(其結構不同).

## 2026-12-01 一般物件之判定改用wsemi `isPlainObj`(第789項)

- 換前逐項核對語意差: 自寫版 `Object.getPrototypeOf(o)` 為 `Object.prototype` 或 `null` 才算; wsemi 1.9.91 之 `isPlainObj` 另認他realm(`vm` 新context、iframe)之 `Object.prototype`,且判型拋錯(已撤銷之Proxy)回 `false` 而不拋. 兩處差異皆合規格V4(判型即拋錯時視為未給), 故直接換、刪自寫版; 本realm之輸入(含 `Object.create(null)`、Date、類別實例、包裝物件)結果相同, 既有測試斷言不必改.
- 先寫測試再換: 新增兩案(他realm之一般物件照常讀取; 已撤銷之Proxy不拋錯而取預設)於未改之 `src` 2/2 紅, 換後綠. 已撤銷之Proxy之斷言用 `assert.ok(!threw, 固定訊息)`, 不把該值內插進訊息(組訊息時會拋錯).
- 公開API(`WCluster.cluster`)之opt為已撤銷之Proxy時, `WClusterCore` 對所有mode共用之 `get(opt, 'kNumber')` 先拋原生TypeError, 到不了 `isPlainObj`; 換函數只改變內部直接呼叫者(`parseOpt`/`resolveRecipe`/`emeans`)之行為, API層須動既有mode才合V4, 列待裁示.
- 單一判定套到兩個呼叫點(Core閘門、`parseOpt`), 各加一個「改回舊之自寫判定」之變異(M60、M61), 以證兩點皆接上新判定.
- eslint(專案設定)要求單引號: `vm.runInNewContext` 之程式字串外層用單引號、內層用雙引號.
- wsemi 1.9.90 → 1.9.91: 本庫用到之wsemi函數(`dtpick`、`isbol`、`isnum`、`isearr`、`iseobj`、`cint`、`isfun`、`iseint`、`isenum`)之相對import遞移封閉集41檔兩版逐位相同, 新增者只有 `isPlainObj` 與其內部 `_plainKind`; 本庫不用wsemi之fs寫入類函數, 該版之破壞性變更(寫入類拒收以分隔字元結尾之路徑等)無站點.

## 2026-12-02 opt之讀取改經wsemi `getOptReader`(第795項)

- **先問既有測試釘住了什麼再決定範圍**: 規格V4丙要求非一般物件之opt整份視為未給,但既有測試「K3/V4: opt本身非一般物件…」以「結果等於 `{ mode: 'e-means', kNumber: 4, … }` 之基準」釘住「非一般物件之opt其共用鍵(`mode`、`kNumber`、`usePCA`、`seed`)照讀」. 全面改 `rd` 讀鍵會使它紅,且屬任務〈不得改變〉之未列處置,故只對 `rd.opt === 'unreadable'`(判型即拋錯)整份視為未給,其餘沿用lodash `get`,其餘列待裁示. 動工前先Grep釘住被改之物之測試(skill validate Step 2 第6點)才看得到.
- **`getOptReader` 把已撤銷之函數Proxy歸 `'invalid'`(非 `'unreadable'`)**: `typeof` 為 `'function'` 而不經陷阱,與類別實例、Date同類. 入口以 `rd.opt === 'unreadable'` 判者涵蓋已撤銷之物件Proxy與 `getPrototypeOf` 陷阱拋錯之Proxy,但涵蓋不到已撤銷之函數Proxy; 後者之lodash `get` 仍拋TypeError. 無法以 `getOptReader` 單獨區分「已撤銷之函數Proxy」與「一般之非一般物件」,故非自寫判型不可解,列待裁示(state 已知缺口①).
- **上輪報告稱 `emeans`/`resolveRecipe`/`parseOpt` 對已撤銷之Proxy取預設,實測 `emeans` 仍拋TypeError**(`emeans` 於 `resolveRecipe` 之後讀 `opt.stats`): 上輪之測試只測 `resolveRecipe`. 「已撤銷之Proxy」類須逐一測全部讀opt之入口(輸入空間表: 入口 × opt狀態),不只測被改之函數.
- **讀取器吞掉存取器之拋錯,使「以拋錯之getter偵測是否被讀」之測試失效**: 既有「既有mode不讀取e-means專屬之opt鍵」以拋錯之getter為偵測,改經 `rd.read` 後即使被讀也不拋錯而照綠(變異M39「拿掉 `mode === 'e-means'` 閘門」因而存活); 改為getter記錄讀取(`reads.push(key)`)並斷言未讀取後,M39被殺. 同形: 要證「每鍵只讀一次」亦以getter計數,不以拋錯.
- **測「只讀自有屬性」須暫加不可列舉屬性於 `Object.prototype`**: 只有一般物件之繼承鍵來源是 `Object.prototype`(其餘繼承者屬非一般物件). 於同步區段內 `defineProperty`(`enumerable: false`)後隨即 `delete`(`finally`); API層之 `cluster()` 於呼叫之同步區段內即讀完opt(含e-means整段計算),故呼叫後隨即移除、再 `await`. eslint之 `no-extend-native` 以單行 `eslint-disable-next-line` 並註理由.
- **`getOptReader` 之 `opt.debug` 警告同 tag 同 key 每行程一次**: 測試警告前先 `getOptReader.resetWarned()`; 警告訊息之每鍵描述與預設描述寫成固定詞彙,以變異(改預設描述)證測試真的比對全文.
- **L3對拍之語料自帶非決定性**: 首版語料含無效 `seed`(e-means改用隨機初始化),新舊差4案實為舊版對舊版亦不同; 先以「舊版跑兩次須0差異」之負對照發現,改語料後0差. 對拍之語料各案須先確認舊版自身可重現.
- 變異表隨程式碼改寫: 舊錨點(`isPlainObj(opt)`、`optNum` 之回傳式)消失,SKIP者須逐項改新錨點; 閘門變異若與讀取器之語意重疊(`rd.opt === 'object'` 與 `rd.read` 對非一般物件回 `undefined` 等價)會成為等價變異,先簡化程式(Core之 `ev` 正規化對下游等價,已刪)而不補測.

## 2026-12-02 最末輪: opt全面經 `getOptReader`、`kNumber`/`seed` 列K3例外(第795項主控裁定)

- **「有嚴格鍵之入口」要逐入口判定,且與讀取條件有關**: Core讀 `kNumber`(所有mode)即有嚴格鍵,故 `cluster` 對非一般物件之opt一律拒收; `seed` 只在 `k-means`/`e-means` 才讀(k-medoids不使用,等同未宣告之鍵),讀取條件寫在同一處(`if (mode === 'k-means' || mode === 'e-means')`),k-medoids 之無效 seed 不拒、存取器不被觸發(測試以讀取次數0斷言). `PCA` 無嚴格鍵 → 視為未給. `parseOpt` 之 `seed` 嚴格 → `resolveRecipe`/`emeans` 亦拒收非一般物件,上輪「`emeans` 對已撤銷之Proxy取預設」之處置因此被取代(`emeans` 內之 `unreadable` 守門已刪).
- **新舊行為差異先以探測實測再寫README**: 修前 `k-means`/`k-medoids` 對 `kNumber` 之 `3.7` 取整為4、`'0x3'` 當3、`'x'`/`true` 改用2、`> n` 拋函式庫自己之訊息; `e-means` 一律改用2; `k-means` 之 `seed` 為數字字串 `'7'` 或 `NaN` 時函式庫以原生錯誤失敗(`this.randomGenerator is not a function`). 凡寫進〈Breaking changes〉之「原本如何」皆來自對改前 `src` 之實跑,不憑讀碼推論.
- **`kEmeans` 之 `kNumberRaw`、自有之 `seed` 檢測因Core已嚴格檢測而成冗餘,連同變異一併移除**(同一鍵單一解讀): `k = Math.min(kNumber, n)`(未給之預設2於資料僅1列時為1). 留著只會有兩處不同步之判準.
- **測試以第三方函式庫為中介時,暫加 `Object.prototype` 之繼承鍵會被該函式庫讀走**: 驗「只讀自有屬性」時對 `seed` 暫加繼承值,`ml-kmeans` 於其自建之選項物件讀到該繼承值而失敗(非本庫所讀); 改以只經本庫程式碼之 `e-means` 驗該鍵.
- **對拍語料之非決定性來源**: 無效或 `null` 之 `seed`(e-means改隨機初始化)使舊版對舊版即不同,語料中之此類案先移除、改由單元測試驗; 對拍同時以兩個基準(前輪成果、HEAD)各跑一次,「非改變處置之案」對兩者皆須逐位相同.
- **K4 轉換之變異存活之因**: `batchSize` 經 `Math.min` 等隱式轉換,`resolveRecipe` 之結果看不出 `parseOpt` 是否已轉換; 原先由 `seed` 之斷言附帶殺死,`seed` 改走嚴格讀取後該變異存活——補直接斷言 `parseOpt` 之回傳值型別.

## 2026-12-06 物件陣列之有效欄位與取值、`jaccardBitset` 之位元判定、`rd.strictInt`(第951項④,下游盤查wr1206之CL1、CL2、CL4、CL6)

- **lodash `each`/`values` 對「`length` 為非負整數」之物件當類陣列**: 只有 `length` 值為非負整數時發作(浮點值不發作);初版測試資料以浮點值為 `length`,修前不紅(無鑑別力); 改以整數值(原第0欄乘100取整)後修前紅. 另: 發作時三mode之現象不同——`k-medoids` 靜默回空 `keys` 與無意義分群、`k-means` 拋 `Argument out of range`、`e-means` 拋 `invalid data[0]: must be a non-empty array`; 稿內之「只拋錯」說法須依各mode實測. `length` 值極大(如 2^31)時舊碼之走訪近似無窮迴圈,故不以之跑修前版,改用 2^20 量級之整數.
- **同一函數另有兩個盤查未列之缺陷**(實測): ①欄之去留依標記字串出現在首列或末列而不同(首列之 `'-'` 使該欄被保留並以字串參與距離);②僅部分列才有之欄被保留(各列缺不同欄而個數相同時值錯位,個數不同時依mode拋錯或以不等長向量靜默計算). 新規則「有效欄位 = 每列皆有且每格為有效數字」一併收斂; 欄名只需取自首列(其餘列才有之欄不可能各列皆有),故用 `Object.keys(ltdt[0])` 即可,不需 `getltdtkeys` 之聯集.
- **欄序與改前逐位相同之論證**: 改前 `ks` 為普通物件(整數形式之鍵先遞增、其餘依首見順序),改後取自首列之 `Object.keys`(同一規則); 有效欄位必在首列,故兩者之序相同(測試「欄序」於修前即綠,L3 之 `objkeys` 資料集 821 案同).「欄序依首列」另以其餘列(含末列)之鍵插入順序不同之案守住(變異 M86 `Object.keys(ltdt[n - 1])`)——否則取任一列之鍵之變異於各列順序相同之資料下存活.
- **「檢測之值即使用之值」要求每格只讀一次**: 改為一次走訪同時檢測與轉值(欄為單位,首個無效即放棄該欄),以存取器計數(首次讀得有效字串、其後讀得非數字)驗證;「讀兩次」之變異(M89 `Number(dt[k])`)被殺.
- **`rd.strictInt` 對 `Number(rd.strict(…, iseint))` 之逐值差異(對 92 個輸入實測)只有 `-0`/`'-0'`**: `cint` 後 `-0` 為 `0`; 其餘(含 `'1e3'`、`' 7 '`、`'+7'`、安全整數邊界、2^53 起之無效值)結果與訊息逐字相同. `seed` 為 `-0` 與 `0` 之分群結果相同(k-means、e-means 各 4 種寫法驗過).
- **`jaccardBitset` 之位元判定**: `v[i]` 之真假使 `'0'`、`true`、`2`、`'x'` 皆為1位元; 改為 `isenum`+`Number` 取候選值、`packRow` 只受理 0 或 1(曾設 number 之 `0`/`1` 快路徑,實測每趟 2000x2000 格 29.7 對 29.4 ms 無差別,且其各變異於 mutcheck 全存活而移除),布林依K5拒收(`isenum(true)` 為 false),不以「布林當1/0」另開例外——若日後須收布林,須先改規格而非本函數. 錯誤訊息要帶列索引,故內部 `packRow(v, ri)` 供 `packBits`(匯出,簽章不變)與 `jaccardBitset` 共用.
- **改 CRLF 檔之變異錨點不得含換行**: `WClusterCore.mjs`、`README.md`、`WCluster.mjs` 為 CRLF,`WEmeans.mjs`、`jaccardBitset.mjs`、測試檔為 LF(`git ls-files --eol` 查; Bash 中 `grep -c $'\r'` 在此殼層不可靠,會對每行皆命中); 變異錨點取單行片段.
- **對拍工具之自證**: 同一根跑兩次 0 差異、多一案、少一案、加 1 ulp、少一個群成員各被偵測; 另以 4 種植入新版之變異(欄序排序、`kNumber` 去上限、值經 `Math.fround`、`seed` 改寬鬆)驗語料之可觀察性(各 138/9/661/33 案不同)——語料中「欄名為整數形式與含空白點之欄」「seed 取多種寫法」「無效 opt 113案」缺一則對應變異不可見.

## 2026-12-06 `nCompNIPALS` 改 `rd.int`(第951項④續,CL3)

- **改前現況先實測再定處置**(`nCompNIPALS` 交給 `ml-pca` 前之值 = `cint(isnum 通過之值)`): `0` 與負數以 `ml-matrix` 原生訊息拒收(`Submatrix indices are out of range`、`First argument must be a positive number or an array`),`cint` 為四捨五入而非取整(`0.5` 得1、`1.5` 得2、`2.9` 得3、`3.1` 得3),`'0x3'` 得3,`Infinity` 得 `Number.MAX_VALUE` 而以回顯該數值之維度訊息拒收. 改為 `rd.int(…, { min: 1 })` 後無效者一律取預設2: `0.5`、`2.9`、`3.1`、`'0x3'` 由原本之1、3、3、3 維變為2 維(有效輸入不變),`1.5`、`'1.5'` 恰與原取整結果同為2(L3 中屬「改前改後相同」之 10 案,非缺陷情境之漏網).
- **同一鍵有兩處讀取(Core 與 `WPCAMat`)時,結果層互為備援**: Core 先以 `rd.int` 轉為有效整數再交 `WPCAMat`,後者再以 `rd.int` 讀一次——只改 Core 之下界(`{ min: 1 }` → `{}`)時,`0` 經 `WPCAMat` 再被判無效而取2,L3 結果層看不出(對拍 0 差異); 只有 `opt.debug` 警告之來源 tag(`w-cluster cluster` 對 `w-cluster PCA`)區分得出,故測試須含「cluster 入口對 `0` 發出 cluster 之警告」之案(M77 由它殺死),`WCluster.PCA` 入口另以 `0` 之結果案殺 M80.
- **警告詞彙被既有測試逐字釘住**: `unit-optRead.test.mjs` 兩案以 `must be a number` 逐字比對警告,改讀取方式前先 Grep 該詞彙(Step 2 第6點),先改寫斷言即得「改前紅」證據.
- **變異批次之測試檔清單須隨新增測試檔更新**: `test/tools/mutate-eMeans.mjs` 之 `testFiles` 為固定清單,新增 `unit-nComp.test.mjs` 後未列入時 M77、M80、M103 於批次中假存活(它們專屬之案不在被跑之檔內); 加入後 105/105 被殺. 新增測試檔時同步檢查該清單.
- **`WClusterMat.mjs:204-208` 之 `isnum(kNumber)`/`cint(kNumber)` 不屬同類**: 它重檢 Core 已以 `rd.strictInt` 嚴格檢測並轉值之 `kNumber`(內部,CL8),非讀 opt,不動.

## 2026-12-07 PAM、CLARA、0/1 列之 phi 距離(`pamMedoids`、`claraMedoids`、`phiBitset`; Gitea #316)

- **上界取自資料時不可交給 `iseint` 之 `min`/`max`**: wsemi `iseint` 對空範圍(`min > max`)把兩者皆視為未給(文件載明),`funDistIndex` 之列索引以 `{ min: 0, max: n - 1 }` 判定時,`n = 0` 反而什麼整數都放行. 範圍自行比較(`x >= 0 && x < n`); 已保證非空者(`checkK` 之 `n >= 1`)不受影響.
- **「降幅 ≤ tol 即停」之邊界寫成 `bestD >= -tol`**: 原寫法於降幅恰等於 tol 時仍交換; 以整數距離之邊界案(降幅恰為 1,`tol: 1`)才分得出.
- **距離和溢位須明拒**: 各點之距離和皆 `Infinity` 時,「取最小者」之迴圈一個都選不到,原本以 `-1` 當中心繼續算出垃圾結果.
- **迴圈次數固定者用 `for`,不用「`while (med.length < k)`」**: 後者於變異(拿掉 `push`)時成為同步無窮迴圈,只能以逾時判定(不算殺).
- **「看似等價」之存活變異先做差分比對再下結論**: 把每個存活變異套用於 `src` 複本,以同一批語料(整數同分、歐氏、極小 1e-20、極大 1e308 之距離,有無 `seed`,位長 0 ~ 96)比對回傳值、拋錯訊息與 `funDist` 之呼叫序; 首輪 71 個存活中 12 個行為不同(皆為真缺口: `seed` 未給變成固定序列、`tol` 未傳至各組、極小距離時第 1 個中心選錯、2 位之列之 phi 等),補案後其餘全部相同.
- **亂數之算式要能直接斷言**: `seed` 之結果穩定性取決於「32 位元輸出 ÷ 2^32」,除數差 1 幾乎不會反映在分群結果,故抽為 `uniformOf(seed)` 以逐位比對守住.
- **以同一語料驗「不呼叫某全域函數」**: 未給 `seed` 與給 `seed` 之差,以計次之 `Math.random` 替身(於 `finally` 還原)分辨; 只比結果分不出「固定種子之假隨機」.

## 2026-12-15 純矩陣輸入之單一檢測入口 `checkMat`(cl1208)

- **先量「現況 54 格」再動工**: 預設設定(`k-medoids`+`usePCA: true`)下 6 列資料中一格為 `NaN`/`Infinity` 時,結果為 1 群與 5 群之靜默錯分(應為 3 與 3); 三mode × `usePCA` 真假 × 9 種資料(正常、`'-'`、`NaN`、`Infinity`、`null`、列長不一短與長、全數字字串、字串混數字)之 54 格對照中,改前 36 格無效資料有 8 格靜默分群(餘 28 格以第三方或 e-means 之不同訊息拒收),數字字串於 `usePCA: false` 時 `gmat` 仍為字串. 改後 36 格無效資料全數以固定訊息拒收; 另 3 格(`usePCA: true` 之字串混數字,轉值後某欄標準差為 0,由 `ml-pca` 拒收,屬探測資料之性質,見下)共 39 格拒收.
- **檢測轉值與型別判定之順序**: Core 先以 `isearr` 判列型別(`data is not of the same type`),再交 `checkMat`; 先交 `checkMat` 會使「零長度打包列」與 typed array 列於 `cluster` 之既有拒收訊息改變. `WCluster.PCA` 無此先行判定,故接受 typed array 列. 兩入口之差異是刻意保留,非遺漏.
- **`-0` 之保留**: `Number(v)` 與 `isenum` 皆保留 `-0`; 對拍之雜湊須以序列化區分 `-0` 與 `0`(`JSON.stringify` 不分,改用自寫序列化),否則「轉值把 `-0` 變 `0`」之變異判不出.
- **探測資料之零變異欄陷阱**: 以 `usePCA: true` 探測「字串混數字」類資料時,若某欄各列皆同值(或字串轉數字後同值),`ml-pca` 以 `Cannot scale the dataset (standard deviation is zero at index N)` 拒收,此訊息屬第三方、與本輪檢測無關; 探測與對拍之合成資料各欄須逐筆相異(skill 測試 §6.2),否則把此拒收誤認為 `checkMat` 之結果.
- **對拍須窄正規化並附負對照**: 唯一預期之訊息差異為單欄資料 + `usePCA: true` 時 `nCompNIPALS[N] is more than the dimension[D] of data` 改為固定詞彙; 只在此形狀(保留 D)正規化,另植「D 不符」「其他訊息」之負對照,證明正規化不會吞掉真差異. 409 案(有效輸入逐位相同,缺陷情境依預期不同)與獨立預言機三方比對,工具以多寫一檔、少寫一檔、改一數字與 3 項真實原始碼變異自證.
- **同一規則集中為單一包裝,接線須逐點守門**: 2 個呼叫點(Core mat 分支、`WCluster.PCA`)加 1 個第二道(`flattenMat`); `unit-checkMat` 以識別字掃描(去註解後比對 `\bcheckMat\b`、`\bisenum\b`,附別名、中括號字串、解構、註解之盲點自測)守住「只有 `checkMat` 一份格值迴圈」,並以變異「PCA 入口改回直接讀」「Core 改回直接讀」「讀兩次」各殺一次.
- **改鍵處置前先 Grep 釘住舊處置之斷言**(第 1 次全套仍紅 4 案之教訓): 改 `mode`、`usePCA`、`funDist` 為嚴格鍵、改 `nCompNIPALS` 訊息時,`unit-nComp` 之維度訊息斷言、`unit-optRead` 之存取器拋錯、`opt.debug` 警告與 `console.warn` 案釘住舊處置; 先 Grep 這些鍵之字面再改,可避免首次全套才發現.
- **變異錨點隨改碼消失**: 原 M19、M73、M75、M76 之錨點(舊寫法之 `usePCA`/`mode` 判斷)於改為嚴格鍵後不存在,工具報 SKIP,須改指新寫法(`rd.strict('usePCA', …)` 一行內之判準)而非刪除; 新增 M104~M126 對應 `checkMat` 之列長、轉值、讀取次數、PCA 入口接線、Core 接線、嚴格鍵、訊息詞彙與 `isArrOrTypedArr` 換用.
- **效能**: 10,000 列 × 50 欄,`checkMat` 之額外成本相對整體 `cluster` 時間落在約 −15% ~ +25%(含雜訊,兩次量測,後一次機器負載高),e-means 與 k-means 於 `usePCA:false` 之最小耗時差約 +5 ~ +38 ms,其餘格與 PCA 或 k-medoids 之秒級耗時相比不可辨; 複製為新陣列(不改寫使用端資料)是主要成本,K4(檢測之值即使用之值)要求之. 量測時機器負載會使數字寬幅漂移,比較以最小值與 `ginds` 雜湊一致為準,中位數僅供參考.
- **`length` 也是一條讀取通道(外審之高嚴重度條目)**: 初版 `checkMat` 讀 `row.length` 後只比對 `=== 0` 與首列之值,Proxy 回報字串 `'0'` 即使 `new Array('0')` 得 `['0']`、`j < '0'` 零次執行,字串列未經任何格值檢測就進入分群; 負數則得原生 `RangeError`. 凡自不可信之陣列取得 `length`,先驗為非負整數且不大於 2^32 − 1 再用於配置與迴圈界(`isArrLen`; 外層另須 ≥ 1,且因 `isearr` 與 `checkMat` 各讀一次,以「空運行得讀取次數、讓最後一次回 0」之測試釘住 `n < 1`). 「每格只讀一次」之 Proxy 計數測試只改格之回傳值,沒有改 `length`,故未發現——測試之變造須涵蓋該檢測所讀之每一條通道(格、列、`length`).
- **案名所宣稱之情境須真實建構**: 原案名寫「跨realm」,案內只用同 realm 之陣列與型別陣列; 外審以案名對案內建構才抓到. 改為以 `vm.createContext` 建第二個 realm,並確認 `!(x instanceof Array)`; 拒收側亦補跨 realm 之 `DataView` 與類陣列物件.
- **mutcheck 之等價存活有固定形狀**: `new Array(n)`、`new Array(d)` 之引數改 `undefined`(其後逐位指派決定最終長度)與「其後必被無條件覆寫之初值」(`let d = 0`,首列必設 `d`)為等價; 另 `funDist` 預設值 `null → undefined` 因 `WClusterMat.mjs` 以 `get(opt, 'funDist', null)` 讀取而等價. 非等價者(`WClusterMat` 之 `throw new Error('invalid mode')`、單列之維度 `data[0].length`)須補直接案: 公開入口因 Core 已嚴格檢測而走不到前者,單列資料只在 `PCA([[1, 2]], { nCompNIPALS: 3 })` 才區分 `data[0]` 與 `data[1]`.
- **外審重現先於採信**: 9 條中 1 條屬實而高(長度)、1 條部分屬實(文件把「打包列經 `checkMat`、結果不變」寫成「不經此」)、其餘多為既存行為(型別判定之訊息、單列之預設 `kNumber`、`getOptReader` 之 `debug` 先讀)或 wsemi 判型之既定語意(偽造標籤); 逐條以舊版鏡像與審查副本各跑重現輸入(對照新舊)才能分清「本輪新增」與「既存」.
- **上限常數之邊界須「恰為上限」「上限加一」成對**: `isArrLen` 之 `ARR_LEN_MAX`(2^32 − 1)被 mutcheck 改為減 1、`<=` 改 `<` 時存活,原案只測 2^32 與非整數、沒有恰為上限者. 補一對案(Proxy 之 `length` 回報 2^32 − 1: 列於第 3 格(`j = 2`)為 `undefined` 而以位置訊息拒、外層於第 3 列(`i = 2`)拒; 回報 2^32: 列拒 `invalid data[0]: must be an array`、外層拒 `data is not eff. array`),因 `new Array(2^32 − 1)` 不實際配置記憶體而可行. mutate-eMeans 對應 M139(`<=` 改 `<`)、M140(常數減 1). **此類案須自帶防呆**: 初版案之 Proxy 只改 `length`,當檢測被移除(M106)或入口未接線(M115)時,實作會真的走訪 2^32 − 1 個索引,測試程序記憶體耗盡而中止(離開碼 134,變異工具判 UNDECIDED、非被殺); 修前版(舊碼)亦同(CPU 滿載懸置,已手動終止). 改為 Proxy 計數索引讀取、超過 50 次即拋明確訊息(`runaway`),正確之實作至多讀 3 個索引,錯誤之實作則於數毫秒內得到紅燈而不拖垮程序. **護欄須同時計 `get` 與 `has`**: 第二版只計 `get`,舊碼以 `map`/`forEach` 走訪缺項時只走 `has`(Proxy 之 `get` 不被呼叫,底層只有 2~3 個元素,缺項回 `false`),仍空轉約 40 億次(CPU 滿載逾 3 分鐘,mocha 之案時限對同步迴圈無效,須外力終止該行程); 補 `has` 計數後舊碼鏡像 0.3 秒內失敗. 寫此類案時,以修前版與數個拿掉檢測之變異各跑一次,確認紅為快速失敗.
- **mutcheck 之逾時列先以 `--rerun --ids … --test-timeout 5000` 重跑**: 逾時 4 個中 3 個為真懸置(格值迴圈不執行使下游懸置、判型取反使迴圈不結束),`--test-timeout` 使懸置之案於 5 秒內轉為新增紅案而被殺,不必補案; 1 個僅改訊息字串者首輪判逾時而重跑 5.6 s 即被殺,不可據首輪逕判為缺口.

## 2026-12-29 兩件外審發現之修正: 原始格之上限、`funDist` 回傳值、呼叫當下取定各列、錯誤訊息(cl1753)

- **「第二道檢測」不等於「有檢測」**: e-means 之 1e100 上限原只在 `flattenMat`,其輸入於 `usePCA: true`(預設)時已是降維後之值,標準化後必為個位數,故文件所載之上限在預設設定下從不生效. 文件寫「輸入」者,檢測點須在任何轉換(標準化、降維、置中)之前; 以「同一個無效值 × 會改變數值之選項之開與關」成對測試才看得出.
- **判準不變、只改檢測點時,錯誤之先後也是行為**: 列之種類不符原在讀 opt 之後才拋. 把各列之取定(`takeRows`)提前到讀 opt 之前時,拋錯仍留在原處,`cluster([1, 2], { kNumber: 0 })` 之訊息才不變. 以「外層形狀 × 列之種類 × mode × `usePCA`」全表(1,086 格)新舊逐格比對: 成功變失敗 0 格、成功而結果不同 0 格、只改訊息 246 格.
- **wsemi `isearr` 對長度 1 之陣列有另一層意義**: 它把 `[[]]`、`[null]`、`[NaN]`、`['']` 視為無效陣列(唯一元素為空值). 用作「非空陣列」之檢測時,單列資料之錯誤訊息會停在外層. 要驗的是「至少 1 列」時以 `isarr` 加列數判定(`rowCountOf`). 同理 `iseobj` 不收空物件: 判「是不是物件列」與「有沒有可用欄位」是兩件事,併在一個判定裡訊息就只剩一種.
- **非同步函數於 `await` 之後再讀使用端之陣列**: 外層陣列在呼叫後被替換、清空、插入時,`gltdt` 與 `ginds`／`gmat` 對不上. 測「替換」不夠,「附加於末」一案新舊皆過(索引不受影響),「清空」「插入於首」才分得出; 三種皆測才知道哪些案有鑑別力.
- **V11 之預讀使修前可觀察之順序有測法**: opt 之各鍵皆做成記錄次序之存取器,並於讀 `debug` 時把其餘各鍵改為後值: 晚讀者會取到後值而使結果不同. 只驗「各鍵讀一次」驗不出先後.
- **大小上限之測試不配置記憶體**: 於案內暫替 `globalThis.Float64Array` 為只記錄長度並拋錯之替身,斷言「超過上限者未要求配置」「恰為上限者以該格數要求配置」,成對即釘住邊界,與機器之記憶體無關; 原案以「配置約 64 GB 會失敗」為前提,在能配置之機器上會紅.
- **修前紅之複本另置**: 把改前之 `src` 與新測試放在 `tmp` 下之複本再跑,不佔用工作區之 `src`,排鎖等待時仍可改碼. 走訪超大稀疏陣列之案在改前版會實走 42 億格(約 2 分鐘): 改用計次之 Proxy(`get` 與 `has` 皆計)後立即轉紅.
- **距離函數之極小負值**: 使用端以 `1 - 相似度` 自寫距離者,捨入可得 `-1e-17` 之類之值. 比照 `pamMedoids` 一律拒收(訊息帶兩列之索引),於 README 與 JSDoc 寫明以 `Math.max(0, d)` 處理; 不在庫內靜默改為 0(那是替使用端決定誤差容許).
- **降維與單列、重合列之既有行為**(改前改後相同,非本輪範圍): 僅 1 列而 `usePCA: true` 時,`k-means` 與 `e-means` 以不相干之訊息失敗(降維後為非有限值); `k-means` 搭配 `usePCA: true` 於標準化後相異之列過少時(實測: 3 列中 1 格為 1e20 以上,其餘兩列幾乎重合; 同樣之大值於 6 列則不發生)以第三方之 `Row index out of range` 失敗. 見回饋 #39.
