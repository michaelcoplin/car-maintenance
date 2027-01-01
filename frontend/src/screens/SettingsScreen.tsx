import { useEffect, useState } from 'react'
import { addType, listUsers, removeType, renameType, restoreType, userAction, type AppUser, type MaintType, type TypesReply, type UserAction } from '../api'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { IconPicker } from '../components/IconPicker'
import { KindIcon } from '../components/KindIcon'
import { CUSTOM_DEFAULT_ICON } from '../lib/icons'
import { AuthError, changePassword } from '../lib/auth'

type Pending = { kind: 'delete' | 'reset_password'; user: AppUser }

function statusText(status: string): string {
  if (status === 'FORCE_CHANGE_PASSWORD') return 'Has not signed in yet'
  if (status === 'CONFIRMED') return 'Active'
  return status.toLowerCase().replaceAll('_', ' ')
}

export function SettingsScreen(props: { me: string; types: MaintType[]; onTypesChanged: (types: MaintType[]) => void; onSignOut: () => void }) {
  const { me, onSignOut } = props
  return (
    <section className="screen">
      <h1>Settings</h1>
      <TypesSection types={props.types} onChanged={props.onTypesChanged} />
      <Account me={me} onSignOut={onSignOut} />
      <Users me={me} />
    </section>
  )
}

function Account({ me, onSignOut }: { me: string; onSignOut: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setMessage('')
    if (next !== again) {
      setError('The two new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await changePassword(current, next)
      setCurrent('')
      setNext('')
      setAgain('')
      setMessage('Your password was changed.')
    } catch (err) {
      setError(err instanceof AuthError ? err.message.replace('Incorrect email or password.', 'Your current password is incorrect.') : 'Could not change the password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form onSubmit={submit} className="card-form">
        <h2>Account</h2>
        <p className="hint">Signed in as <strong>{me || 'unknown'}</strong>. This email is your user ID.</p>
        <label>
          Current password
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <label>
          New password
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        </label>
        <label>
          New password again
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
        </label>
        <p className="hint">At least 12 characters, with upper and lower case letters, a number and a symbol.</p>
        {error && <p role="alert" className="error">{error}</p>}
        {message && <p role="status" className="ok-msg">{message}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Change password'}</button>
      </form>
      <button type="button" className="danger" onClick={onSignOut}>Sign out</button>
    </>
  )
}

function Users({ me }: { me: string }) {
  const [users, setUsers] = useState<AppUser[] | null>(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)

  useEffect(() => {
    let live = true
    listUsers()
      .then((res) => live && setUsers(res.users))
      .catch((err) => live && setError(err instanceof Error ? err.message : 'Could not load the users.'))
    return () => {
      live = false
    }
  }, [])

  async function run(body: UserAction, done: string): Promise<boolean> {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const res = await userAction(body)
      setUsers(res.users)
      setMessage(done)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const target = email.trim()
    if (await run({ action: 'create', email: target }, `${target} was invited. They were emailed a temporary password.`)) setEmail('')
  }

  async function confirmed() {
    if (!pending) return
    const { kind, user } = pending
    setPending(null)
    if (kind === 'delete') await run({ action: 'delete', email: user.email }, `${user.email} was removed.`)
    else await run({ action: 'reset_password', email: user.email }, `A temporary password was emailed to ${user.email}.`)
  }

  return (
    <>
      <h2>Users</h2>
      <p className="hint">Everyone listed here signs in with their email and password and sees all the vehicles.</p>
      {users === null && !error && <p className="hint">Loading...</p>}
      <ul className="people">
        {(users ?? []).map((u) => {
          const mine = u.email.toLowerCase() === me.toLowerCase()
          return (
            <li key={u.email} className="person">
              <div>
                <strong>{u.email}</strong>
                {mine && <em> (you)</em>}
                <span className="sub">{statusText(u.status)}</span>
              </div>
              {!mine && (
                <div className="row wrap">
                  <button type="button" disabled={busy} onClick={() => setPending({ kind: 'reset_password', user: u })} aria-label={`Reset password for ${u.email}`}>Reset password</button>
                  <button type="button" className="danger" disabled={busy} onClick={() => setPending({ kind: 'delete', user: u })} aria-label={`Remove ${u.email}`}>Remove</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <form onSubmit={add} className="card-form">
        <h2>Invite a user</h2>
        <label>
          Email address
          <input type="email" inputMode="email" autoCapitalize="none" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <p className="hint">They get an email with a temporary password and choose their own when they first sign in.</p>
        <button className="primary" type="submit" disabled={busy}>Invite and send email</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status" className="ok-msg">{message}</p>}
      {pending && (
        <ConfirmDialog
          title={pending.kind === 'delete' ? 'Remove this user?' : 'Reset this password?'}
          message={
            pending.kind === 'delete'
              ? `${pending.user.email} will no longer be able to sign in. Vehicles and records are not affected.`
              : `${pending.user.email} will get an email with a temporary password and must choose a new one at their next sign-in.`
          }
          confirmLabel={pending.kind === 'delete' ? 'Remove' : 'Reset and email'}
          tone={pending.kind === 'delete' ? 'danger' : 'primary'}
          onConfirm={() => void confirmed()}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  )
}

function TypesSection({ types, onChanged }: { types: MaintType[]; onChanged: (types: MaintType[]) => void }) {
  const [newName, setNewName] = useState('')
  const [newIcon, setNewIcon] = useState(CUSTOM_DEFAULT_ICON)
  const [renameIcon, setRenameIcon] = useState(CUSTOM_DEFAULT_ICON)
  const [renaming, setRenaming] = useState<MaintType | null>(null)
  const [renameTo, setRenameTo] = useState('')
  const [removing, setRemoving] = useState<MaintType | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const byName = (a: MaintType, b: MaintType) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })
  const active = types.filter((t) => !t.retired).sort(byName)
  const hidden = types.filter((t) => t.retired).sort(byName)

  async function run(work: () => Promise<TypesReply>, done: (r: TypesReply) => string): Promise<boolean> {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const res = await work()
      onChanged(res.types)
      setMessage(done(res))
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (await run(() => addType(name, newIcon), () => `${name} was added.`)) {
      setNewName('')
      setNewIcon(CUSTOM_DEFAULT_ICON)
    }
  }

  async function saveRename(e: React.FormEvent) {
    e.preventDefault()
    if (!renaming) return
    const target = renaming
    const name = renameTo.trim()
    if (await run(() => renameType(target.key, name, renameIcon), () => `Saved ${name}.`)) setRenaming(null)
  }

  async function confirmRemove() {
    if (!removing) return
    const target = removing
    setRemoving(null)
    await run(
      () => removeType(target.key),
      (r) => (r.removed === 'deleted' ? `${target.label} was deleted.` : `${target.label} was removed from the list. Its records are kept.`),
    )
  }

  return (
    <>
      <h2>Maintenance types</h2>
      <p className="hint">These are the choices when you add a record. Editing a type changes its name and picture on every record. Removing one hides it from the list and keeps its existing records.</p>
      <ul className="people">
        {active.map((t) => (
          <li key={t.key} className="person">
            <div className="with-icon">
              <KindIcon icon={t.icon} size={40} />
              <div>
                <strong>{t.label}</strong>
                {t.label !== t.default_label && t.builtin && <span className="sub">Originally {t.default_label}</span>}
                {!t.builtin && <span className="sub">Custom type</span>}
              </div>
            </div>
            <div className="row wrap">
              <button type="button" disabled={busy} onClick={() => { setRenaming(t); setRenameTo(t.label); setRenameIcon(t.icon); setError(''); setMessage('') }} aria-label={`Edit ${t.label}`}>Edit</button>
              <button type="button" className="danger" disabled={busy} onClick={() => setRemoving(t)} aria-label={`Remove ${t.label}`}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <>
          <h3>Removed types</h3>
          <ul className="people">
            {hidden.map((t) => (
              <li key={t.key} className="person">
                <div className="with-icon"><KindIcon icon={t.icon} size={40} /><div><strong>{t.label}</strong><span className="sub">Hidden from the list. Existing records are kept.</span></div></div>
                <div className="row wrap">
                  <button type="button" disabled={busy} onClick={() => void run(() => restoreType(t.key), () => `${t.label} was restored.`)} aria-label={`Restore ${t.label}`}>Restore</button>
                  <button type="button" disabled={busy} onClick={() => { setRenaming(t); setRenameTo(t.label); setRenameIcon(t.icon); setError(''); setMessage('') }} aria-label={`Edit ${t.label}`}>Edit</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <form onSubmit={add} className="card-form">
        <h2>Add a type</h2>
        <label>
          Name
          <input value={newName} maxLength={40} placeholder="For example Coolant flush" onChange={(e) => setNewName(e.target.value)} required />
        </label>
        <IconPicker value={newIcon} onChange={setNewIcon} />
        <p className="hint">A new type records date, mileage, work completed, price, invoices and an optional next-due date or mileage.</p>
        <button className="primary" type="submit" disabled={busy}>Add type</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status" className="ok-msg">{message}</p>}
      {renaming && (
        <div className="backdrop" onClick={() => setRenaming(null)}>
          <form role="dialog" aria-modal="true" aria-label="Edit type" className="dialog" onClick={(e) => e.stopPropagation()} onSubmit={saveRename}>
            <h2>Edit type</h2>
            <label>
              Name
              <input value={renameTo} maxLength={40} onChange={(e) => setRenameTo(e.target.value)} required />
            </label>
            <IconPicker value={renameIcon} onChange={setRenameIcon} />
            {renaming.builtin && <p className="hint">Originally called {renaming.default_label}. Type that name to go back to it.</p>}
            <div className="row">
              <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
              <button type="submit" className="primary" disabled={busy}>Save</button>
            </div>
          </form>
        </div>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this type?"
          message={
            removing.builtin
              ? `${removing.label} will no longer be offered when you add a record. Existing records keep it, and you can restore it later.`
              : `${removing.label} will be deleted if no record uses it. Otherwise it is hidden from the list and its records are kept, and you can restore it later.`
          }
          confirmLabel="Remove"
          onConfirm={() => void confirmRemove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  )
}