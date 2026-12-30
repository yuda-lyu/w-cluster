/* eslint-disable quotes, no-template-curly-in-string */
// e-means之變異證明(配套工具, 非測試檔): 於 test/_tmp/mut-eMeans/<id>/ 複製 src 與測試檔, 套用單點變異後以mocha執行, 預期失敗(變異被殺)
// 用法(於套件根目錄): node test/tools/mutate-eMeans.mjs [變異id前綴, 可多個以逗號分隔]; 結果印出並寫入 test/_tmp/mut-eMeans/result.tsv
// 變異點為源碼之逐字片段, 源碼改動致片段不再唯一時該項顯示SKIP, 須同步更新本表; 無mocha摘要行者顯示UNDECIDED(未判定, 須重跑該項)
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'

const root = path.resolve('.')
const outRoot = path.join(root, 'test', '_tmp', 'mut-eMeans')
const testFiles = ['unit-eMeans.test.mjs', 'unit-optRead.test.mjs', 'unit-objRows.test.mjs', 'jaccardBitset.test.mjs', 'unit-nComp.test.mjs', 'unit-checkMat.test.mjs', 'unit-rows.test.mjs', 'unit-funDist.test.mjs', 'unit-pcaRank.test.mjs', 'unit-inputRead.test.mjs', 'phiBitset.test.mjs']

const M = [
    ['M01-revival-disabled', 'WEmeans.mjs', '&& tau > 0) {', '&& tau > 1e9) {'],
    ['M02-cosine-removed', 'WEmeans.mjs', 'return alpha0 * (ALPHA_MIN_FACTOR + (1 - ALPHA_MIN_FACTOR) * cosine)', 'return alpha0'],
    ['M03-finalize-removed', 'WEmeans.mjs', 'C[o + t] = passSums[o + t] / passCounts[j]', 'C[o + t] = C[o + t]'],
    ['M04-ema-weight', 'WEmeans.mjs', 'let weight = alpha * nj / mass', 'let weight = alpha'],
    ['M05-ema-no-decay', 'WEmeans.mjs', 'usage[j] *= decay', 'usage[j] *= 1'],
    ['M06-batchlaw-exponent', 'WEmeans.mjs', 'quality: [0.00439175, 0.134749, 0.876473, 0.813344]', 'quality: [0.00439175, 0.134749, 0.87, 0.813344]'],
    ['M07-steplaw-coef', 'WEmeans.mjs', 'const ALPHA_LAW = [0.8244, -0.4617, 0.9003, -0.4498, -0.1057]', 'const ALPHA_LAW = [0.8244, -0.46, 0.9003, -0.4498, -0.1057]'],
    ['M08-epochrows-remainder', 'WEmeans.mjs', 'if (remainder > 0) {', 'if (remainder > 1e18) {'],
    ['M09-no-revival-max-d', 'WEmeans.mjs', 'const NO_REVIVAL_MAX_D = 2', 'const NO_REVIVAL_MAX_D = 1'],
    ['M10-auto-quality-max-d', 'WEmeans.mjs', 'const AUTO_QUALITY_MAX_D = 16', 'const AUTO_QUALITY_MAX_D = 8'],
    ['M11-nearest-tie', 'WClusterNearest.mjs', 'if (v1 < bestv) {', 'if (v1 <= bestv) {'],
    ['M11b-nearest-tie-v2', 'WClusterNearest.mjs', 'if (v2 < bestv) {', 'if (v2 <= bestv) {'],
    ['M11c-nearest-tie-v3', 'WClusterNearest.mjs', 'if (v3 < bestv) {', 'if (v3 <= bestv) {'],
    ['M11d-nearest-tie-tail', 'WClusterNearest.mjs', 'if (v < bestv) {', 'if (v <= bestv) {'],
    ['M12-accumulate-dim', 'WClusterNearest.mjs', 'sums[so + t] += X[xo + t]', 'sums[so + t] += X[xo]'],
    ['M13-dist-count', 'WClusterNearest.mjs', 'stats.dist += nRows * k', 'stats.dist += nRows'],
    ['M14-split-sign', 'WClusterUtil.mjs', 'let off = (t % 2 === 0 ? 1 : -1) * eps', 'let off = eps'],
    ['M15-split-half', 'WClusterUtil.mjs', 'let half = usage[s] / 2', 'let half = usage[s]'],
    ['M16-split-collapsed', 'WClusterUtil.mjs', 'if (collapsed) {', 'if (false) {'],
    ['M17-flatten-validate', 'WClusterUtil.mjs', 'if (!isenum(v)) {', 'if (false) {'],
    ['M18-flatten-convert', 'WClusterUtil.mjs', 'let x = Number(v)', "let x = typeof v === 'string' ? 0 : v"],
    //M19(原WClusterMat之mode白名單, 2026-12-15 cl1208 隨裁示2移除): 改指Core之mode讀取改回一般鍵(給了而無效取預設, 不拒收)
    ['M19-core-mode-loose', 'WClusterCore.mjs', "rd.strictEnum('mode', 'k-medoids', MODES)", "rd('mode', 'k-medoids', (v) => MODES.includes(v), 'one of the modes', 'k-medoids')"],
    ['M20-kNumber-check', 'WClusterCore.mjs', "rd.strictInt('kNumber', 2, { min: 1, max: n },", "rd.strictInt('kNumber', 2, {},"],
    ['M21-lloyd-mean', 'WClusterLloyd.mjs', 'C[o + t] = sums[o + t] / nj', 'C[o + t] = sums[o + t] / (nj + 1)'],
    ['M22-epoch-shuffle-seed', 'WEmeans.mjs', 'permutation(n, makeRng(epochSeed(seed, e)))', 'permutation(n, makeRng(Math.floor(Math.random() * 4294967296)))'],
    ['M23-last-labels', 'WEmeans.mjs', 'labels[rowsView[i]] = bLabel[i]', 'labels[i] = bLabel[i]'],
    ['M24-init-usage', 'WEmeans.mjs', 'const INIT_USAGE = 1e-10', 'const INIT_USAGE = 1'],
    ['M25-check-every', 'WEmeans.mjs', 'const CHECK_UNUSED_EVERY = 5', 'const CHECK_UNUSED_EVERY = 7'],
    ['M26-kpp-trials', 'WClusterUtil.mjs', 'let nTrials = 2 + Math.floor(Math.log(k))', 'let nTrials = 2'],
    ['M27-flatten-rowlen', 'WClusterUtil.mjs', 'if (row.length !== d) {', 'if (false) {'],
    ['M28-opt-validate', 'WEmeans.mjs', '(x) => isenum(x, chk)', '() => true'],
    ['M29-lloyd-split', 'WClusterLloyd.mjs', 'if (nEmpty > 0) {', 'if (false) {'],
    ['M31-default-k', 'WClusterMat.mjs', 'let k = Math.min(kNumber, n)', 'let k = kNumber'],
    ['M32-unvisited-label', 'WClusterMat.mjs', 'labels[rows[i]] = lab[i]', 'labels[rows[i]] = 0'],
    ['M33-revival-every6', 'WEmeans.mjs', 'const CHECK_UNUSED_EVERY = 5', 'const CHECK_UNUSED_EVERY = 6'],
    ['M34-donor-weight', 'WClusterUtil.mjs', 'Math.log(weight[j]) - Math.log(-Math.log(u))', 'Math.log(Math.sqrt(weight[j])) - Math.log(-Math.log(u))'],
    ['M35-ignore-initrows', 'WEmeans.mjs', 'C = pickRows(X, d, opt.initRows)', 'C = pickRows(X, d, initRows(n, k, seed + 1))'],
    ['M36-no-center', 'WClusterMat.mjs', '    centerColumns(X, n, d)', '    void 0'],
    ['M37-no-bound', 'WClusterUtil.mjs', 'if (x > MAX_ABS_VALUE || x < -MAX_ABS_VALUE) {', 'if (false) {'],
    ['M38-parseopt-plain', 'WEmeans.mjs', "let rd = getOptReader(OPT_TAG, opt, { keys: ['seed', 'nEpochs', 'batchSize', 'alpha0', 'batchLaw', 'unusedThreshold', 'init'] })", "let rd = getOptReader(OPT_TAG, (typeof opt === 'object' && opt !== null && !Array.isArray(opt)) ? { ...opt } : opt)"],
    ['M39-core-mode-gate', 'WClusterCore.mjs', "let optEmeans = {}\n    if (mode === 'e-means') {", 'let optEmeans = {}\n    if (true) {'],
    ['M41-flatten-alloc-guard', 'WClusterUtil.mjs', "throw new Error('invalid data: must be small enough to be processed in memory')", "throw err"],
    ['M42-init-copy', 'WEmeans.mjs', 'let init = C.slice()', 'let init = new Float64Array(C.length)'],
    ['M30-seed-strict', 'WClusterCore.mjs', "rd.strictInt('seed', null, {}, 'a safe integer')", "rd.int('seed', null, {}, 'a safe integer')"],
    //opt.init(貪婪k-means++初始化)與其單一擁有者initKMeansPP
    ['M43-init-default', 'WEmeans.mjs', "rd.enum('init', 'random',", "rd.enum('init', 'k-means++',"],
    ['M44-init-names', 'WEmeans.mjs', "const INIT_NAMES = ['random', 'k-means++']", "const INIT_NAMES = ['random', 'k-means++', 'kmeans++']"],
    ['M45-init-ignored', 'WEmeans.mjs', "else if (recipe.init === 'k-means++') {", 'else if (false) {'],
    ['M46-init-over-initrows', 'WEmeans.mjs', 'else if (opt && opt.initRows instanceof Int32Array && opt.initRows.length === k) {', "else if (recipe.init !== 'k-means++' && opt && opt.initRows instanceof Int32Array && opt.initRows.length === k) {"],
    ['M47-init-seed', 'WEmeans.mjs', 'C = initKMeansPP(X, n, d, k, seed, stats)', 'C = initKMeansPP(X, n, d, k, seed + 1, stats)'],
    ['M48-init-stats', 'WEmeans.mjs', 'C = initKMeansPP(X, n, d, k, seed, stats)', 'C = initKMeansPP(X, n, d, k, seed, newStats())'],
    ['M49-recipe-init', 'WEmeans.mjs', '        init: o.init,', "        init: 'random',"],
    ['M50-core-init', 'WClusterCore.mjs', "init: rd.read('init'),", 'init: undefined,'],
    ['M51-mat-init', 'WClusterMat.mjs', "'unusedThreshold', 'init', 'debug', 'funLog'], (key) => {", "'unusedThreshold', 'debug', 'funLog'], (key) => {"],
    ['M52-kpp-target', 'WClusterUtil.mjs', 'let target = rng.random() * acc', 'let target = rng.random()'],
    ['M53-kpp-greedy', 'WClusterUtil.mjs', 'if (s < bestPot || bestRow < 0) {', 'if (s > bestPot) {'],
    ['M54-kpp-min-closest', 'WClusterUtil.mjs', 'let m = dd < closest[i] ? dd : closest[i]', 'let m = dd'],
    ['M55-kpp-count', 'WClusterUtil.mjs', '            stats.dist += n', '            stats.dist += 0'],
    ['M56-lloyd-kpp-ignored', 'WClusterLloyd.mjs', "else if (opt.init === 'kmeans++') {", 'else if (false) {'],
    //外審(2026-11-17)指出原測試未殺死之變異: 首個中心固定取第0列、D^2和為0時不隨機取列、距離和溢位時無有效列
    ['M57-kpp-first-fixed', 'WClusterUtil.mjs', 'let first = rng.randInt(n)', 'let first = 0'],
    ['M58-kpp-zero-acc', 'WClusterUtil.mjs', 'if (acc <= 0) {', 'if (false) {'],
    ['M59-kpp-overflow-guard', 'WClusterUtil.mjs', 'if (s < bestPot || bestRow < 0) {', 'if (s < bestPot) {'],
    //opt之讀取經wsemi getOptReader(2026-12-02, 第795項; 取代2026-12-01之isPlainObj閘門): 讀取器改回以[[Get]]自讀(讀繼承鍵、存取器拋錯外拋、非一般物件照讀、無rd.strict之固定訊息)、或改讀非一般物件之複本, 須被殺
    ['M60-parseopt-self-reader', 'WEmeans.mjs', "let rd = getOptReader(OPT_TAG, opt, { keys: ['seed', 'nEpochs', 'batchSize', 'alpha0', 'batchLaw', 'unusedThreshold', 'init'] })", "let rd = Object.assign((key, def, check) => { let v = (opt !== null && opt !== undefined) ? opt[key] : undefined; return (v !== undefined && v !== null && check(v) === true) ? v : def }, { strict: (key, def, check) => { let v = (opt !== null && opt !== undefined) ? opt[key] : undefined; if (v === undefined || v === null) { return def } if (check(v) === true) { return v } throw new Error('x') } })"],
    ['M61-core-direct-read', 'WClusterCore.mjs', "nEpochs: rd.read('nEpochs'),", 'nEpochs: (opt || {}).nEpochs,'],
    //Core(有嚴格鍵kNumber、seed): 嚴格讀取、seed僅k-means與e-means讀取、檢測與轉換、mode/useMethod/funDist/usePCA之檢測與警告、debug與funLog之轉傳
    ['M62-core-kNumber-strict', 'WClusterCore.mjs', "rd.strictInt('kNumber'", "rd.int('kNumber'"],
    ['M63-core-seed-mode-gate', 'WClusterCore.mjs', "if (mode === 'k-means' || mode === 'e-means') {", 'if (true) {'],
    ['M64-core-reader-plain', 'WClusterCore.mjs', "let rd = getOptReader('w-cluster cluster', opt, { keys: COMMON_KEYS })", "let rd = getOptReader('w-cluster cluster', (typeof opt === 'object' && opt !== null && !Array.isArray(opt)) ? { ...opt } : opt, { keys: COMMON_KEYS })"],
    ['M65-core-debug-forward', 'WClusterCore.mjs', 'debug: rd.debug,', 'debug: false,'],
    ['M66-parseopt-int-convert', 'WEmeans.mjs', 'return v === null ? null : Number(v)', 'return v'],
    ['M67-parseopt-num-convert', 'WEmeans.mjs', 'return v === null ? def : Number(v)', 'return v === null ? def : v'],
    ['M68-parseopt-debug-defdesc', 'WEmeans.mjs', "'a number greater than 0 and at most 1000', String(DEFAULT_EPOCHS)", "'a number greater than 0 and at most 1000', 'none'"],
    ['M69-core-funlog-forward', 'WClusterCore.mjs', 'funLog: rd.funLog,', 'funLog: null,'],
    ['M70-parseopt-seed-strict', 'WEmeans.mjs', "rd.strictInt('seed', null, {}, 'a safe integer')", "rd.int('seed', null, {}, 'a safe integer')"],
    //seed之轉值(K4: 檢測之值即使用之值)改由rd.strictInt負責: 變異為只檢測不轉值(數字字串原樣傳下去)
    ['M71-parseopt-seed-convert', 'WEmeans.mjs', "rd.strictInt('seed', null, {}, 'a safe integer')", "rd.strict('seed', null, (x) => iseint(x), 'a safe integer')"],
    ['M72-core-seed-convert', 'WClusterCore.mjs', "rd.strictInt('seed', null, {}, 'a safe integer')", "rd.strict('seed', null, (x) => isenum(x) && Number.isSafeInteger(Number(x)), 'a safe integer')"],
    //M73、M75、M76(2026-12-15 cl1208 裁示2: mode、usePCA、funDist 改為嚴格鍵): 檢測放寬為接受任何值
    ['M73-core-mode-check', 'WClusterCore.mjs', "rd.strictEnum('mode', 'k-medoids', MODES)", "rd.strictEnum('mode', 'k-medoids', [...MODES, 'kmeans', 'zzz'])"],
    ['M74-core-usemethod-check', 'WClusterCore.mjs', "rd.enum('useMethod', 'fasterPAM', USE_METHODS)", "rd('useMethod', 'fasterPAM', () => true)"],
    ['M75-core-fundist-check', 'WClusterCore.mjs', "rd.strictFun('funDist', null)", "rd.strict('funDist', null, () => true)"],
    ['M76-core-usepca-check', 'WClusterCore.mjs', "rd.strictBol('usePCA', true)", "rd.strict('usePCA', true, () => true)"],
    ['M77-core-ncomp-check', 'WClusterCore.mjs', "rd.int('nCompNIPALS', 2, { min: 1 },", "rd.int('nCompNIPALS', 2, {},"],
    //PCA(無嚴格鍵): 非一般物件整份視為未給、鍵之檢測
    ['M78-pca-reader-plain', 'WPCAMat.mjs', "let rd = getOptReader('w-cluster PCA', opt, { keys: ['scale', 'nCompNIPALS'] })", "let rd = getOptReader('w-cluster PCA', (typeof opt === 'object' && opt !== null && !Array.isArray(opt)) ? { ...opt } : opt, { keys: ['scale', 'nCompNIPALS'] })"],
    ['M79-pca-scale-check', 'WPCAMat.mjs', "rd('scale', true, isbol,", "rd('scale', true, () => true,"],
    ['M80-pca-ncomp-check', 'WPCAMat.mjs', "rd.int('nCompNIPALS', 2, { min: 1 },", "rd.int('nCompNIPALS', 2, {},"],
    //kEmeans轉傳debug、funLog給選項解析
    ['M81-mat-debug-keys', 'WClusterMat.mjs', "'unusedThreshold', 'init', 'debug', 'funLog'], (key) => {", "'unusedThreshold', 'init'], (key) => {"],
    //物件陣列之有效欄位與取值(R-OBJ-01, 第951項④): 檢測、轉值、自有鍵、無有效欄位、欄序來源
    ['M82-obj-validate', 'WClusterCore.mjs', 'if (Number.isNaN(v)) {', 'if (false) {'],
    ['M83-obj-convert', 'WClusterCore.mjs', 'col[i] = v', 'col[i] = ltdt[i][k]'],
    ['M84-obj-own-key', 'WClusterCore.mjs', 'let v = hasKey(ltdt[i], k) ? numAt(ltdt[i], k) : NaN', 'let v = numAt(ltdt[i], k)'],
    ['M85-obj-no-eff-guard', 'WClusterCore.mjs', 'if (ks.length === 0) {', 'if (false) {'],
    ['M86-obj-keys-from-last-row', 'WClusterCore.mjs', 'for (let k of keysOf(ltdt[0])) {', 'for (let k of keysOf(ltdt[n - 1])) {'],
    ['M87-obj-keys-sorted', 'WClusterCore.mjs', 'for (let k of keysOf(ltdt[0])) {', 'for (let k of keysOf(ltdt[0]).sort()) {'],
    ['M88-obj-skip-first-row', 'WClusterCore.mjs', 'let v = hasKey(ltdt[i], k) ? numAt(ltdt[i], k) : NaN', 'let v = hasKey(ltdt[i === 0 ? 1 : i], k) ? numAt(ltdt[i === 0 ? 1 : i], k) : NaN'],
    ['M89-cell-read-twice', 'WClusterCheckMat.mjs', 'return isenum(v) ? Number(v) : NaN', 'return isenum(v) ? Number(row[k]) : NaN'],
    ['M90-obj-mat-rowmajor', 'WClusterCore.mjs', 'r[j] = cols[j][i]', 'r[j] = cols[j][n - 1 - i]'],
    //jaccardBitset之位元判定(R-JB-01)
    ['M91-bit-no-throw', 'jaccardBitset.mjs', 'if (b !== 0 && b !== 1) {', 'if (false) {'],
    ['M92-cell-bool-as-number', 'WClusterCheckMat.mjs', 'return isenum(v) ? Number(v) : NaN', "return (isenum(v) || typeof v === 'boolean') ? Number(v) : NaN"],
    ['M93-cell-no-isenum', 'WClusterCheckMat.mjs', 'return isenum(v) ? Number(v) : NaN', 'return Number(v)'],
    ['M94-bit-range', 'jaccardBitset.mjs', 'if (b !== 0 && b !== 1) {', 'if (b !== 0 && b !== 1 && b !== 2) {'],
    ['M97-cell-no-convert', 'WClusterCheckMat.mjs', 'return isenum(v) ? Number(v) : NaN', 'return isenum(v) ? v : NaN'],
    ['M98-obj-hasown', 'WClusterCore.mjs', 'Object.prototype.propertyIsEnumerable.call(o, k)', 'Object.prototype.hasOwnProperty.call(o, k)'],
    //nCompNIPALS 以 rd.int 讀取(第951項④續, R-EM-03 修訂): 預設值、描述(警告詞彙)、下界(M77、M80 已改指新寫法)
    ['M99-core-ncomp-default', 'WClusterCore.mjs', "rd.int('nCompNIPALS', 2,", "rd.int('nCompNIPALS', 3,"],
    ['M100-pca-ncomp-default', 'WPCAMat.mjs', "rd.int('nCompNIPALS', 2,", "rd.int('nCompNIPALS', 3,"],
    ['M101-core-ncomp-desc', 'WClusterCore.mjs', "{ min: 1 }, 'a positive integer')", "{ min: 1 }, 'a number')"],
    ['M102-pca-ncomp-desc', 'WPCAMat.mjs', "{ min: 1 }, 'a positive integer')", "{ min: 1 }, 'a number')"],
    ['M103-pca-ncomp-nonint', 'WPCAMat.mjs', "rd.int('nCompNIPALS', 2, { min: 1 }, 'a positive integer')", "Math.round(rd('nCompNIPALS', 2, (x) => (typeof x === 'number' && x >= 0.5) || (typeof x === 'string' && x.trim() !== '' && Number(x) >= 0.5), 'a positive integer', '2'))"],
    ['M95-bit-no-row-index', 'jaccardBitset.mjs', 'data[r] = packRow(row, len, r)', 'data[r] = packRow(row, len, null)'],
    ['M96-bit-truthy', 'jaccardBitset.mjs', 'let b = numAt(v, i)', 'let b = v[i] ? 1 : 0'],
    //純矩陣單一檢測入口 checkMat(R-MAT-01, 2026-12-15 cl1208 裁示1): 列長、轉值、各格檢測、列型別、首列非空、非陣列/空陣列之入口檢測、回傳複本、每格只讀一次、列只讀一次、位置字樣; 與兩處接線(PCA入口、Core之mat分支)
    ['M104-mat-rowlen', 'WClusterCheckMat.mjs', 'if (d !== null && len !== d) {', 'if (false) {'],
    ['M105-mat-convert', 'WClusterCheckMat.mjs', 'r[j] = v', 'r[j] = row[j]'],
    ['M106-mat-validate', 'WClusterCheckMat.mjs', 'if (Number.isNaN(v)) {', 'if (false) {'],
    ['M107-mat-first-row-nonempty', 'WClusterCheckMat.mjs', 'if (len === 0) {', 'if (false) {'],
    ['M108-mat-row-type', 'WClusterCheckMat.mjs', 'len = isArrOrTypedArr(row) ? lenOf(row) : -1', 'len = lenOf(row)'],
    ['M109-mat-return-original', 'WClusterCheckMat.mjs', 'return mat', 'return data'],
    ['M110-mat-eff-array', 'WClusterCheckMat.mjs', 'return Array.isArray(v) ? lenOf(v) : -1', 'return lenOf(v)'],
    ['M111-outer-by-tag', 'WClusterCheckMat.mjs', 'return Array.isArray(v) ? lenOf(v) : -1', "return Object.prototype.toString.call(v) === '[object Array]' ? lenOf(v) : -1"],
    ['M113-mat-pos-swapped', 'WClusterCheckMat.mjs', 'invalid data[${i}][${j}]: must be a valid number', 'invalid data[${j}][${i}]: must be a valid number'],
    ['M114-mat-len-pos', 'WClusterCheckMat.mjs', 'invalid ${name}[${i}]: must have the same length as ${name}[0]', 'invalid ${name}[${i + 1}]: must have the same length as ${name}[0]'],
    ['M115-pca-entry-wiring', 'WCluster.mjs', 'let mat = checkMat(data)', 'let mat = data'],
    ['M116-core-entry-wiring', 'WClusterCore.mjs', 'mat = checkMat(rows)', 'mat = rows'],
    //外審: Proxy等可回報字串或非整數之length, 使配置與走訪失準而略過格值檢測 => 外層與各列之length須為合法之陣列長度(只讀一次)
    ['M127-len-valid', 'WClusterCheckMat.mjs', 'return isArrLen(n) ? n : -1', 'return n'],
    ['M129-mat-outerlen-nonempty', 'WClusterCheckMat.mjs', 'if (n < 1) {', 'if (n < 0) {'],
    ['M130-mat-arrlen-isinteger', 'WClusterCheckMat.mjs', 'return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX', 'return v >= 0 && v <= ARR_LEN_MAX'],
    ['M131-mat-arrlen-lower', 'WClusterCheckMat.mjs', 'return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX', 'return Number.isInteger(v) && v >= -1 && v <= ARR_LEN_MAX'],
    ['M132-mat-arrlen-upper', 'WClusterCheckMat.mjs', 'return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX', 'return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX + 1'],
    //2^32-1(合法之最大陣列長度)之邊界(mutcheck M006、M018之補案): 上限改為不含、常數減1
    ['M139-mat-arrlen-upper-exclusive', 'WClusterCheckMat.mjs', 'return Number.isInteger(v) && v >= 0 && v <= ARR_LEN_MAX', 'return Number.isInteger(v) && v >= 0 && v < ARR_LEN_MAX'],
    ['M140-mat-arrlen-const-minus1', 'WClusterCheckMat.mjs', 'const ARR_LEN_MAX = 4294967295', 'const ARR_LEN_MAX = 4294967294'],
    ['M133-len-read-twice', 'WClusterCheckMat.mjs', 'let n = v.length', 'let n = v.length; v.length'],
    ['M134-mat-rowlen-msg-pos', 'WClusterCheckMat.mjs', 'invalid ${name}[${i}]: must be an array', 'invalid ${name}[${i + 1}]: must be an array'],
    //外審: 識別字計數之守門可被「呼叫 checkMat 而不用其回傳」騙過 => 以行為案(數字字串須轉值)殺之
    ['M137-pca-entry-call-unused', 'WCluster.mjs', 'let mat = checkMat(data)', 'let mat = (checkMat(data), data)'],
    ['M138-core-entry-call-unused', 'WClusterCore.mjs', 'mat = checkMat(rows)', 'mat = (checkMat(rows), rows)'],
    //WClusterMat不再白名單後改用k-medoids(mutcheck M066、M067之補案): 不屬三種之mode拒收
    ['M135-mat-invalid-mode-nothrow', 'WClusterMat.mjs', "throw new Error('invalid mode')", 'rs = await kMedoids(data, kNumber, { funDist, useMethod })'],
    //單列資料之維度取自首列(mutcheck M068之補案)
    ['M136-pca-dim-from-second-row', 'WPCAMat.mjs', 'let n = data[0].length', 'let n = data[1].length'],
    //裁示2: mode、usePCA、funDist 嚴格鍵之餘項(M19、M73、M75、M76 已改指新寫法): 改回一般鍵(無效取預設)、funDist只於k-medoids讀取
    ['M117-core-usepca-loose', 'WClusterCore.mjs', "rd.strictBol('usePCA', true)", "rd('usePCA', true, (v) => typeof v === 'boolean', 'a boolean', 'true')"],
    ['M118-core-fundist-loose', 'WClusterCore.mjs', "rd.strictFun('funDist', null)", "rd('funDist', null, (v) => typeof v === 'function', 'a function', 'null')"],
    ['M119-core-fundist-mode-gate', 'WClusterCore.mjs', "let funDist = rd.strictFun('funDist', null)", "let funDist = mode === 'k-medoids' ? rd.strictFun('funDist', null) : null"],
    ['M120-core-mode-default', 'WClusterCore.mjs', "rd.strictEnum('mode', 'k-medoids', MODES)", "rd.strictEnum('mode', 'k-means', MODES)"],
    //裁示3: phiBitset 以 wsemi isArrOrTypedArr 判定列(取代自寫之 isArrLike): 型別陣列列被拒、非陣列列被收
    ['M121-row-array-only', 'WClusterCheckMat.mjs', 'len = isArrOrTypedArr(row) ? lenOf(row) : -1', 'len = Array.isArray(row) ? lenOf(row) : -1'],
    //裁示4: nCompNIPALS 超過資料維度之訊息為固定詞彙(不帶使用端之N)、上界為資料維度
    ['M123-ncomp-msg-echo-n', 'WPCAMat.mjs', 'invalid opt.nCompNIPALS: must be a positive integer not more than the dimension[${n}] of data', 'nCompNIPALS[${nCompNIPALS}] is more than the dimension[${n}] of data'],
    ['M124-ncomp-upper-off-by-one', 'WPCAMat.mjs', 'if (nCompNIPALS > n) {', 'if (nCompNIPALS > n + 1) {'],
    ['M125-ncomp-msg-dim', 'WPCAMat.mjs', 'not more than the dimension[${n}] of data', 'not more than the dimension[${nCompNIPALS}] of data'],
    ['M126-ncomp-upper-ge', 'WPCAMat.mjs', 'if (nCompNIPALS > n) {', 'if (nCompNIPALS >= n) {'],
    //原始格之絕對值上限於PCA之前檢測、僅e-means(R-EM-04); 上限之兩側
    ['M141-core-maxabs-removed', 'WClusterCore.mjs', 'checkMaxAbs(mat)', 'void 0'],
    ['M142-core-maxabs-all-modes', 'WClusterCore.mjs', "if (mode === 'e-means') {\n        checkMaxAbs(mat)", 'if (true) {\n        checkMaxAbs(mat)'],
    ['M143-maxabs-upper', 'WClusterUtil.mjs', 'if (x > MAX_ABS_VALUE || x < -MAX_ABS_VALUE) {', 'if (x >= MAX_ABS_VALUE || x < -MAX_ABS_VALUE) {'],
    ['M144-maxabs-lower', 'WClusterUtil.mjs', 'if (x > MAX_ABS_VALUE || x < -MAX_ABS_VALUE) {', 'if (x > MAX_ABS_VALUE) {'],
    //flattenMat之格數上限為明定之數值(R-EM-04): 常數、邊界、整個移除
    ['M145-flatten-max-cells-const', 'WClusterUtil.mjs', 'const MAX_CELLS = 4294967295', 'const MAX_CELLS = 4294967294'],
    ['M146-flatten-max-cells-ge', 'WClusterUtil.mjs', 'if (n * d > MAX_CELLS) {', 'if (n * d >= MAX_CELLS) {'],
    ['M147-flatten-max-cells-removed', 'WClusterUtil.mjs', 'if (n * d > MAX_CELLS) {', 'if (false) {'],
    //列之種類、錯誤訊息、列於呼叫當下取定(R-MAT-01、R-OBJ-01)
    ['M148-core-gltdt-from-data', 'WClusterCore.mjs', 'return rows[ind]', 'return data[ind]'],
    ['M149-core-empty-object-row', 'WClusterCore.mjs', 'if (Object.keys(v).length === 0) {', 'if (false) {'],
    ['M150-core-empty-array-row', 'WClusterCore.mjs', 'if (isarr(v)) {', 'if (isarr(v) && v.length > 0) {'],
    ['M151-core-single-row-msg', 'WClusterCore.mjs', "n === 1 ? 'invalid data[0]: must be an array' : 'data is not of the same type'", "'data is not of the same type'"],
    ['M152-core-mixed-rows', 'WClusterCore.mjs', "if (t === '' || (i > 0 && t !== type)) {", "if (t === '') {"],
    ['M153-core-row-read-twice', 'WClusterCore.mjs', 'rows.push(row)', 'rows.push(data[i])'],
    //鍵之預讀(規格V11: debug、funLog晚於全部業務鍵)與模式專用鍵之條件讀取(R-OPT-01)
    ['M154-core-keys-removed', 'WClusterCore.mjs', ', { keys: COMMON_KEYS })', ')'],
    ['M155-core-keys-with-seed', 'WClusterCore.mjs', "'funDist', 'useMethod']", "'funDist', 'useMethod', 'seed']"],
    ['M156-pca-keys-removed', 'WPCAMat.mjs', ", { keys: ['scale', 'nCompNIPALS'] })", ')'],
    ['M157-parseopt-keys-removed', 'WEmeans.mjs', ", { keys: ['seed', 'nEpochs', 'batchSize', 'alpha0', 'batchLaw', 'unusedThreshold', 'init'] })", ')'],
    ['M158-pam-keys-removed', 'pamMedoids.mjs', "keys: ['maxIter', 'tol']", 'keys: []'],
    ['M159-clara-keys-removed', 'claraMedoids.mjs', "keys: ['seed', 'nSamples', 'sampleSize', 'maxIter', 'tol']", 'keys: []'],
    //funDist回傳值之檢測(R-KM-01): 兩種後端各自之接線、索引、判準之三個條件; 內建歐氏距離不檢
    ['M160-fundist-fasterpam-unchecked', 'WClusterMat.mjs', 'checkDist(funDist(data[i], data[j]), i, j)', 'funDist(data[i], data[j])'],
    ['M161-fundist-simple-unchecked', 'WClusterMat.mjs', 'checkDist(funDist(a, b), kp.get(a), kp.get(b))', 'funDist(a, b)'],
    ['M162-fundist-simple-index', 'WClusterMat.mjs', 'kp.get(a), kp.get(b)', 'kp.get(b), kp.get(b)'],
    ['M163-checkdist-type', 'pamMedoids.mjs', "if (typeof v !== 'number' || !(v >= 0) || v === Infinity) {", 'if (!(v >= 0) || v === Infinity) {'],
    ['M164-checkdist-negative', 'pamMedoids.mjs', "if (typeof v !== 'number' || !(v >= 0) || v === Infinity) {", "if (typeof v !== 'number' || Number.isNaN(v) || v === Infinity) {"],
    ['M165-checkdist-infinity', 'pamMedoids.mjs', "if (typeof v !== 'number' || !(v >= 0) || v === Infinity) {", "if (typeof v !== 'number' || !(v >= 0)) {"],
    ['M166-euclidean-checked', 'WClusterMat.mjs', ': euclidean(data[i], data[j])', ': checkDist(euclidean(data[i], data[j]), i, j)'],
    //jaccardBitset之列檢測(R-JB-01)
    ['M167-jaccard-rows-type', 'jaccardBitset.mjs', 'let n = arrLenOf(rows)\n    if (n < 0) {', 'let n = arrLenOf(rows)\n    if (false) {'],
    //外層、列、格之讀取(R-MAT-01、R-JB-01、R-PHI-01): 每列只讀一次、讀取拋錯者為固定訊息
    ['M112-mat-read-row-twice', 'WClusterCheckMat.mjs', 'let row = rows[i]', 'let row = data[i]'],
    ['M170-read-throw-outer', 'WClusterCheckMat.mjs', 'return Array.isArray(v) ? lenOf(v) : -1\n    }\n    catch (err) {\n        return -1', 'return Array.isArray(v) ? lenOf(v) : -1\n    }\n    catch (err) {\n        throw err'],
    ['M171-read-throw-len', 'WClusterCheckMat.mjs', 'return isArrLen(n) ? n : -1\n    }\n    catch (err) {\n        return -1', 'return isArrLen(n) ? n : -1\n    }\n    catch (err) {\n        throw err'],
    ['M172-read-throw-row', 'WClusterCheckMat.mjs', 'catch (err) {} //讀取拋錯者len仍為-1, 於下拒收', 'finally {}'],
    ['M173-read-throw-cell', 'WClusterCheckMat.mjs', 'catch (err) {\n        return NaN', 'catch (err) {\n        throw err'],
    ['M174-read-throw-core-row', 'WClusterCore.mjs', 'catch (err) {} //讀取拋錯者為null, 於下以種類不符拒收(不外露讀取所拋之訊息)', 'finally {}'],
    ['M175-read-throw-core-keys', 'WClusterCore.mjs', 'catch (err) {\n        return []', 'catch (err) {\n        throw err'],
    ['M176-read-throw-core-haskey', 'WClusterCore.mjs', 'catch (err) {\n        return false', 'catch (err) {\n        throw err'],
    ['M177-packbits-len', 'jaccardBitset.mjs', 'if (len < 0) {', 'if (false) {'],
    ['M178-phi-rows-type', 'phiBitset.mjs', 'if (n < 0) {', 'if (false) {'],
    //PCA之秩與門檻(R-PCA-01): 門檻、僅1列、NIPALS中斷時改用SVD、秩以後之成分記0、變異溢位拒收
    ['M179-pca-eps-zero', 'WPCAMat.mjs', 'const RANK_EPS = Number.EPSILON', 'const RANK_EPS = 0'],
    ['M180-pca-eps-small', 'WPCAMat.mjs', 'const RANK_EPS = Number.EPSILON', 'const RANK_EPS = Number.EPSILON / 16'],
    ['M181-pca-eps-large', 'WPCAMat.mjs', 'const RANK_EPS = Number.EPSILON', 'const RANK_EPS = Number.EPSILON * 16'],
    ['M182-pca-all-same', 'WPCAMat.mjs', 'if (varied[0].length === 0) {', 'if (false) {'],
    ['M196-pca-const-kept', 'WPCAMat.mjs', 'let mat = scale ? varied : data', 'let mat = data'],
    ['M197-pca-const-any', 'WPCAMat.mjs', 'data.some((row) => row[j] !== data[0][j])', 'data.every((row, i) => i === 0 || row[j] !== data[0][j])'],
    ['M183-pca-no-svd', 'WPCAMat.mjs', 'if (rank > nGood) {', 'if (false) {'],
    ['M184-pca-svd-always', 'WPCAMat.mjs', 'if (rank > nGood) {', 'if (true) {'],
    ['M185-pca-svd-all-comps', 'WPCAMat.mjs', 'Math.min(rank, nCompNIPALS)', 'nCompNIPALS'],
    ['M186-pca-rank-unit', 'WPCAMat.mjs', 'v * (mat.length - 1) > tol', 'v > tol * (mat.length - 1) * 1e6'],
    ['M187-pca-no-zero-fill', 'WPCAMat.mjs', 'takeScores(pca.predict(mat).toJSON(), nGood, nCompNIPALS)', 'takeScores(pca.predict(mat).toJSON(), nCompNIPALS, nCompNIPALS)'],
    ['M188-pca-overflow-sum', 'WPCAMat.mjs', 'if (!Number.isFinite(s) || ', 'if ('],
    ['M189-pca-overflow-stdev', 'WPCAMat.mjs', ' || (stdevs && !stdevs.every(Number.isFinite))', ''],
    ['M190-pca-sum-scale', 'WPCAMat.mjs', 'z /= stdevs[j]', 'z /= 1'],
    //距離總和之檢查(R-KM-01): 兩種後端、訊息; nEpochs極小時至少走訪1列(R-EM-02)
    ['M191-sum-unchecked', 'WClusterMat.mjs', 'if (!Number.isFinite(sum)) {', 'if (false) {'],
    ['M192-sum-msg', 'WClusterMat.mjs', 'isCustom ? MSG_SUM :', 'true ? MSG_SUM :'],
    ['M193-sum-simple-unchecked', 'WClusterMat.mjs', '    eachPairDist(data, funDist, () => {})', '    void 0'],
    ['M194-epochrows-zero', 'WEmeans.mjs', 'return [Math.max(1, remainder)]', 'return [remainder]'],
    ['M195-epochrows-min2', 'WEmeans.mjs', 'return [Math.max(1, remainder)]', 'return [Math.max(2, remainder)]'],
]

fs.rmSync(outRoot, { recursive: true, force: true })
let only = process.argv[2] ? process.argv[2].split(',') : null
let rows = []
for (let [id, file, find, rep] of M) {
    if (only && !only.some((p) => id.startsWith(p))) {
        continue
    }
    let dir = path.join(outRoot, id)
    fs.mkdirSync(path.join(dir, 'test'), { recursive: true })
    fs.cpSync(path.join(root, 'src'), path.join(dir, 'src'), { recursive: true })
    for (let t of testFiles) {
        fs.copyFileSync(path.join(root, 'test', t), path.join(dir, 'test', t))
    }
    let fp = path.join(dir, 'src', file)
    let s = fs.readFileSync(fp, 'utf8').replace(/\r\n/g, '\n') //工作區之src有CRLF者, 統一為LF使跨行之片段可比對
    let cnt = s.split(find).length - 1
    if (cnt !== 1) {
        rows.push(`${id}\tSKIP(find count=${cnt})`)
        continue
    }
    fs.writeFileSync(fp, s.replace(find, () => rep))
    let r = spawnSync(process.execPath, [path.join(root, 'node_modules', 'mocha', 'bin', 'mocha.js'), ...testFiles.map((t) => path.join(dir, 'test', t)), '--no-parallel', '--timeout', '60000'], { cwd: dir, encoding: 'utf8', windowsHide: true })
    let out = (r.stdout || '') + (r.stderr || '')
    let pass = (out.match(/(\d+) passing/) || [0, '?'])[1]
    let fail = (out.match(/(\d+) failing/) || [0, '0'])[1]
    let names = []
    let re = /^\s+\d+\) (.+)$/gm
    let m
    while ((m = re.exec(out)) !== null) {
        names.push(m[1].trim())
    }
    //無mocha摘要行(passing數)者為未判定(子行程被中止、載入失敗、spawn失敗等), 不記為被殺
    let verdict = pass === '?' ? `UNDECIDED(status=${r.status},signal=${r.signal},error=${r.error ? r.error.code || r.error.message : ''})` : (r.status !== 0 ? 'KILLED' : 'SURVIVED')
    rows.push(`${id}\t${verdict}\tfail=${fail}\tpass=${pass}\t${[...new Set(names)].slice(0, 3).join(' | ')}`)
}
console.log(rows.join('\n'))
fs.mkdirSync(outRoot, { recursive: true })
fs.writeFileSync(path.join(outRoot, 'result.tsv'), rows.join('\n') + '\n')
