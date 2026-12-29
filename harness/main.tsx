import '@/styles.css'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/tileos/App'
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
Object.assign(window as any, { __store: useStore, __REAL: REAL })
createRoot(document.getElementById('root')!).render(<App />)
