import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icons'
import './App.css'

type Status = { model: string; demo: boolean; device: string }
type Prediction = Status & { prediction: string; scores: Record<string, number> }
type Scan = { file: File; url: string; sample?: number }
type Entry = { scan: Scan; result: Prediction; time: string }

const labels: Record<string, string> = {
  glioma: 'Glioma', meningioma: 'Meningioma', no_tumor: 'No tumor', pituitary: 'Pituitary tumor',
}
const samples = [1, 2, 3, 4]
const sampleUrl = (n: number) => '/samples/scan-0' + n + '.png'
const percent = (score: number) => (100 * score).toFixed(1) + '%'

function Results({ result }: { result: Prediction }) {
  return <div className="results">
    <div className="summary">
      <span>{result.demo ? 'Closest demo match' : 'Predicted class'}</span>
      <h2>{labels[result.prediction]}</h2>
      <p>{result.model} · {result.device.toUpperCase()}</p>
    </div>
    <h3>{result.demo ? 'Similarity by class' : 'Model scores'}</h3>
    {Object.entries(result.scores).sort((a, b) => b[1] - a[1]).map(([key, value], i) =>
      <div className={i === 0 ? 'score top' : 'score'} key={key}>
        <div className="row">{labels[key]}<b>{percent(value)}</b></div>
        <div className="track"><div style={{ width: percent(value) }} /></div>
      </div>)}
    <div className="note"><Icon name="info" size={16} />{result.demo
      ? 'Demo only. Each score measures visual similarity to a reference image. Scores are independent and do not indicate disease risk.'
      : 'Model scores are experimental. Do not use them for medical decisions.'}</div>
  </div>
}

export default function App() {
  const [status, setStatus] = useState<Status | null>()
  const [scan, setScan] = useState<Scan>()
  const [result, setResult] = useState<Prediction>()
  const [history, setHistory] = useState<Entry[]>([])
  const [page, setPage] = useState<'analysis' | 'history'>('analysis')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const output = useRef<HTMLElement>(null)
  const selection = useRef(0)

  useEffect(() => {
    let active = true
    async function check() {
      try {
        const r = await fetch('/api/health', {signal: AbortSignal.timeout(5000)})
        if (!r.ok) throw Error()
        const data = await r.json()
        if (active) setStatus(data)
      } catch { if (active) setStatus(null) }
    }
    void check()
    const timer = window.setInterval(check, 20000)
    return () => { active = false; clearInterval(timer) }
  }, [])

  function clear() {
    selection.current++
    setScan(undefined)
    setResult(undefined)
    setError('')
  }

  async function select(input: File | number) {
    if (busy) return
    clear()
    const id = selection.current
    try {
      let file: File
      if (typeof input === 'number') {
        const response = await fetch(sampleUrl(input))
        if (!response.ok) throw Error()
        file = new File([await response.blob()], 'scan-0' + input + '.png', {type: 'image/png'})
      } else file = input
      if (id !== selection.current) return
      if (!['image/png', 'image/jpeg'].includes(file.type)) return setError('Choose a JPG or PNG image.')
      if (file.size > 10 * 1024 ** 2) return setError('Choose an image up to 10 MB.')
      const reader = new FileReader()
      reader.onload = () => {
        if (selection.current === id) setScan({ file, url: String(reader.result), sample: typeof input === 'number' ? input : undefined })
      }
      reader.onerror = () => { if (id === selection.current) setError('Could not read this file.') }
      reader.readAsDataURL(file)
    } catch { if (id === selection.current) setError('Cannot load sample. Try another image.') }
  }

  async function analyze() {
    if (!scan || busy) return
    setBusy(true)
    setResult(undefined)
    setError('')
    const form = new FormData()
    form.append('file', scan.file)
    try {
      const response = await fetch('/api/predict', {method: 'POST', body: form, signal: AbortSignal.timeout(60000)})
      const data = await response.json()
      if (!response.ok) {
        setError(typeof data.detail === 'string' ? data.detail : 'Could not analyze this image.')
        return
      }
      setResult(data)
      setHistory(old => [{ scan, result: data, time: new Date().toLocaleTimeString() }, ...old].slice(0, 8))
      if (window.innerWidth < 800) output.current?.scrollIntoView({behavior: 'smooth'})
    } catch {
      setError('Could not reach the classifier. Check that FastAPI is running and try again.')
    } finally { setBusy(false) }
  }

  return <>
    <header><div className="bar wrap">
      <div className="brand"><img src="/mark.svg" alt="" />NeuroLens</div>
      <nav>
        <button className={page === 'analysis' ? 'active' : ''} onClick={() => setPage('analysis')}><Icon name="scan" />Analysis</button>
        <button className={page === 'history' ? 'active' : ''} disabled={busy} onClick={() => setPage('history')}><Icon name="history" />History</button>
      </nav>
      <div className={'connection ' + (status ? 'online' : '')}><i />{status ? 'Model online' : status === null ? 'Model offline' : 'Connecting'}</div>
      <button className="help" onClick={() => dialog.current?.showModal()} aria-label="How it works"><Icon name="help" size={19} /><span>How it works</span></button>
    </div></header>
    <main className="wrap">
      {page === 'analysis' ? <>
        <div className="intro row">
          <div><h1>Brain MRI analysis</h1><p>Upload an MRI scan or choose a sample to get a classification.</p></div>
          {status && <button className="mode" onClick={() => dialog.current?.showModal()}><Icon name="flask" size={16}/>{status.demo ? 'Demo model' : status.model}<Icon name="info" size={15}/></button>}
        </div>
        <div className="workspace">
          <section>
            <div className="row"><h2><Icon name="file" size={21}/>Upload scan</h2>
            {scan && <button className="link" disabled={busy} onClick={clear}>Clear</button>}</div>
            <input hidden type="file" accept="image/jpeg,image/png" ref={picker} onChange={e => {
              const file = e.target.files?.[0]
              if (file) void select(file)
              e.target.value = ''
            }}/>
            <button className={'drop' + (dragging ? ' dragging' : '') + (scan ? ' preview' : '')}
              disabled={busy} onClick={() => picker.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
              onDrop={e => {
                e.preventDefault()
                setDragging(false)
                if (e.dataTransfer.files.length === 1) void select(e.dataTransfer.files[0])
                else { clear(); setError('Drop one scan at a time.') }
              }}>
              {scan ? <>
                <img src={scan.url} alt="Selected MRI" onError={() => {clear();setError('Could not preview this image. Choose a readable JPEG or PNG.')}}/>
                <span className="filename"><span>{scan.file.name}</span> · Replace</span>
              </> : <>
                <span className="cloud"><Icon name="upload" size={29}/></span>
                <strong>Drag and drop your MRI scan</strong>
                <span>JPG or PNG · Max 10 MB</span>
                <span className="browse"><Icon name="folder" size={17}/>Browse files</span>
              </>}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="samples">
              <h3>Try a sample scan</h3>
              <div className="tiles">{samples.map(n =>
                <div className="tile" key={n}>
                  <button aria-label={'Select sample 0' + n} aria-pressed={scan?.sample === n} disabled={busy} onClick={() => select(n)}>
                    <img alt="" src={sampleUrl(n)} />
                    {scan?.sample === n && <span><Icon name="tick" size={14}/></span>}
                  </button>
                  <div className="caption">Scan 0{n}<a href={sampleUrl(n)} download aria-label={'Download sample 0' + n} title="Download PNG"><Icon name="download" size={14}/></a></div>
                </div>)}</div>
            </div>
            <button className="primary" onClick={analyze} disabled={!scan || busy}>
              <Icon name="scan" size={19}/>{busy ? 'Analyzing…' : 'Analyze scan'}
            </button>
          </section>
          <section ref={output} aria-live="polite">
            <div className="row"><h2><Icon name="chart" size={21}/>Analysis results</h2>
              <span className={'badge ' + (result ? 'online' : '')}><i/>{busy ? 'Analyzing' : result ? 'Complete' : 'Pending'}</span>
            </div>
            {result ? <Results result={result}/> :
              <div className={'empty' + (busy ? ' working' : '')}>
                <img alt="" src="/brain.svg"/>
                <h2>{busy ? 'Analyzing scan…' : scan ? 'Ready for analysis' : 'Awaiting analysis'}</h2>
                <p>{busy ? 'The model is processing your image.' : scan ? 'Select Analyze scan to see the predicted class and scores.' : 'Your prediction and class scores will appear here after you analyze a scan.'}</p>
              </div>}
          </section>
        </div>
        {status === null && <p className="error" role="alert">FastAPI is offline. Start the server and try again.</p>}
      </> : <>
        <div className="intro row"><div><h1>Scan history</h1><p>Up to eight recent scans, kept in this tab until you refresh.</p></div>
          {history.length > 0 && <button className="link" onClick={() => {setHistory([]); clear()}}>Clear history</button>}
        </div>
        <section className="history">
          {!history.length && <div className="empty"><Icon name="history" size={38}/><h2>No scans yet</h2><button className="link" onClick={() => setPage('analysis')}>Go to analysis</button></div>}
          {history.map((item, i) => <button key={i} onClick={() => {
            clear(); setScan(item.scan); setResult(item.result); setPage('analysis')
          }}><img src={item.scan.url} alt="" /><span>{item.scan.file.name}<small>{item.time} · {item.result.demo ? 'Demo' : item.result.model}</small></span><b>{labels[item.result.prediction]}</b></button>)}
        </section>
      </>}
      <footer><Icon name="shield" size={17}/>For educational use only. Do not use predictions for medical diagnosis.</footer>
    </main>
    <dialog ref={dialog}>
      <div className="row"><h2>How it works</h2><button onClick={() => dialog.current?.close()} aria-label="Close"><Icon name="close" size={22}/></button></div>
      <p>Choose a de-identified brain MRI slice in JPG or PNG format, or try one of the four samples. The download icons save copies for manual upload.</p>
      <p>Click <b>Analyze scan</b> to send the image to the local FastAPI server. The model compares four labels — glioma, meningioma, no tumor and pituitary tumor.</p>
      {status?.demo && <p><b>Demo model.</b> The classifier compares brightness, edges and contrast with 16 examples from the notebook. The four samples were selected to demonstrate different results. They cannot measure accuracy.</p>}
      <p>The model always chooses a class, even for unrelated images. Results may be wrong. The server does not keep a scan archive. Clear History or refresh to remove scans from this tab.</p>
    </dialog>
  </>
}
