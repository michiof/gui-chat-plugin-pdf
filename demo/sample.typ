// The sample PDF for the demo page and the demo video. Build it with:
//   typst compile demo/sample.typ demo/sample.pdf
// BIZ UDGothic is under the SIL Open Font License 1.1, so the PDF it is embedded in can be shared.
#set document(title: "presentPdf sample", date: none)
#set page(paper: "a4", margin: 2cm, numbering: "1 / 1")
#set text(size: 12pt, font: "BIZ UDGothic")
#for n in range(1, 6) [
  #align(center)[#text(size: 28pt, weight: "bold")[Sample page #n]]
  #v(1em)
  これは presentPdf を試すためのダミーの PDF です。This is a dummy PDF for trying presentPdf.
  #v(1em)
  #table(columns: (1fr, 1fr, 1fr), [Item], [Value], [Note], [A], [#(n * 10)], [—], [B], [#(n * 20)], [—])
  #v(2em)
  #lorem(120)
  #if n < 5 { pagebreak() }
]
