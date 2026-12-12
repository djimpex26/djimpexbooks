Free offline bill reader used by Bill scan (src/app.html, readBillPages).

tesseract.min.js, worker.min.js  tesseract.js 7.0.0 (Apache-2.0)
core/*.wasm.js                   tesseract.js-core 6.1.2 (Apache-2.0), LSTM-only builds
lang/eng-traineddata.bin         @tesseract.js-data/eng 4.0.0_best_int (Apache-2.0), the gzipped
                                 eng.traineddata.gz renamed: the Android build unzips and renames
                                 any .gz asset, which broke reading in the APK
pdf.min.js, pdf.worker.min.js    pdfjs-dist 4.10.38 legacy build (Apache-2.0), renamed from .mjs so
                                 Android serves them as JavaScript

One local change in worker.min.js: when the language data is handed over as {code, data},
tesseract.js 7.0.0 initialises with the bytes instead of the code. "t.data" in the
"initializing api" step was changed to "t.code".
