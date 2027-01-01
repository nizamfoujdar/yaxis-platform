import 'dotenv/config'
import app from './app.js'
import { startScheduler } from './lib/scheduler.js'

const PORT = process.env.PORT || 4000

app.listen(PORT, () => {
  console.log(`Y-AXIS Proptech API listening on :${PORT}`)
  startScheduler()
})
