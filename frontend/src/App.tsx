import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadVehicles, SessionExpiredError, type MaintType, type Vehicle } from './api'
import { CarLogo, IconSettings, IconSignOut } from './components/Icons'
import { Login } from './components/Login'
import { isSignedIn, signOut } from './lib/auth'
import { BUILTIN_TYPES, makeTypes, TypesContext } from './lib/typesContext'
import { GarageScreen } from './screens/GarageScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { VehicleScreen } from './screens/VehicleScreen'

type Tab = 'garage' | 'settings'

export function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn())
  const [tab, setTab] = useState<Tab>('garage')
  const [openId, setOpenId] = useState<string | null>(null)
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [types, setTypes] = useState<MaintType[]>(BUILTIN_TYPES)
  const typeInfo = useMemo(() => makeTypes(types), [types])
  const [me, setMe] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const data = await loadVehicles()
      setLoadError('')
      setVehicles(data.vehicles)
      setTypes(data.types)
      setMe(data.me)
      setLoaded(true)
    } catch (err) {
      if (err instanceof SessionExpiredError) setSignedIn(false)
      else setLoadError(err instanceof Error ? err.message : 'Could not load the site.')
    }
  }, [])

  useEffect(() => {
    if (signedIn) void Promise.resolve().then(refresh)
  }, [signedIn, refresh])

  function leave() {
    signOut()
    setSignedIn(false)
    setLoaded(false)
    setVehicles([])
    setOpenId(null)
    setTab('garage')
  }

  function go(next: Tab) {
    setTab(next)
    setOpenId(null)
  }

  if (!signedIn) return <Login onDone={() => setSignedIn(true)} />

  return (
    <TypesContext.Provider value={typeInfo}>
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand-mark small"><CarLogo /></span>
          <h1 className="title">Car Maintenance</h1>
          <nav className="tabs" aria-label="Main">
            <button className={tab === 'garage' ? 'tab on' : 'tab'} aria-current={tab === 'garage' ? 'page' : undefined} onClick={() => go('garage')}>
              <CarLogo />
              <span>Garage</span>
            </button>
            <button className={tab === 'settings' ? 'tab on' : 'tab'} aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => go('settings')}>
              <IconSettings />
              <span>Settings</span>
            </button>
          </nav>
          <button type="button" className="signout" onClick={leave} aria-label="Sign out">
            <IconSignOut /> <span>Sign out</span>
          </button>
        </div>
      </header>
      <div className="content">
        {loadError && (
          <p role="alert" className="error banner">
            {loadError} <button className="link" onClick={() => void refresh()}>Retry</button>
          </p>
        )}
        {!loaded && !loadError && <p className="hint">Loading...</p>}
        {loaded && tab === 'garage' && !openId && (
          <GarageScreen vehicles={vehicles} onOpen={setOpenId} onChanged={() => void refresh()} />
        )}
        {loaded && tab === 'garage' && openId && (
          <VehicleScreen key={openId} vehicleId={openId} onBack={() => { setOpenId(null); void refresh() }} onChanged={() => void refresh()} />
        )}
        {loaded && tab === 'settings' && <SettingsScreen me={me} types={types} onTypesChanged={setTypes} onSignOut={leave} />}
      </div>
    </div>
    </TypesContext.Provider>
  )
}
