import { useState } from 'react';
import { Link } from 'react-router-dom';
import { admin, operations } from '../../api/operations.js';
import { transport } from '../../api/transport.js';
import { useAuth } from '../../contexts/Auth.jsx';
import { useLanguage } from '../../contexts/Language.jsx';
import { useData, useTransportMutation } from '../../hooks/useData.js';
import { useReceipts } from '../../hooks/useReceipts.js';
import { Field, Select, Tabs, formData } from '../../components/common/Forms.jsx';
import ResourcePicker, { labels } from '../../components/common/ResourcePicker.jsx';
import { Confirm, Empty, ErrorBox, Pagination, QueryState } from '../../components/common/States.jsx';
import { compact, entityId, human } from '../../utils/format.js';
import RegistryForm from './RegistryForm.jsx';

const tabs = [['users', 'Users'], ['buses', 'Bus registry'], ['routes', 'Routes'], ['stops', 'Bus stops'],
  ['schedules', 'Schedules'], ['fares', 'Fare tables']];
const roles = ['passenger', 'driver', 'conductor', 'authority', 'admin'];

function UserEdit({ user }) {
  const auth = useAuth();
  const [role, setRole] = useState(user.role);
  const [isActive, setActive] = useState(user.isActive);
  const update = useTransportMutation((data) => admin.save('users', user.id, data), ['users', 'fleet', 'buses'], 'Account updated.');
  return <div className="vstack gap-2 mt-2"><ErrorBox error={update.error} />
    <Select label="Account role" options={roles} value={role} disabled={user.id === auth.user.id}
      onChange={(event) => setRole(event.target.value)} />
    <label><input className="form-check-input me-2" type="checkbox" checked={isActive} disabled={user.id === auth.user.id}
      onChange={(event) => setActive(event.target.checked)} />Active account</label>
    <div><Confirm label="Save account changes" disabled={update.isPending || (user.role === role && user.isActive === isActive)}
      onConfirm={() => update.mutate({ ...(role !== user.role && { role }), ...(isActive !== user.isActive && { isActive }) })}>
      Change account access for {user.email}?
    </Confirm></div>
  </div>;
}

function Users() {
  const [params, setParams] = useState({ page: 1 });
  const query = useData(['users', params], (signal) => admin.users(params, signal));
  return <section className="card p-3"><h2 className="h5">User accounts</h2>
    <form className="row g-2 align-items-end mb-3" onSubmit={(event) => {
      event.preventDefault();
      setParams(compact({ ...formData(event), page: 1 }));
    }}>
      <div className="col-md"><Field label="Name or email" name="q" maxLength={80} /></div>
      <div className="col-md"><Select label="Role filter" name="role" options={roles} empty="All roles" /></div>
      <div className="col-md"><Select label="Account status" name="isActive" empty="All states">
        <option value="true">Active</option><option value="false">Inactive</option>
      </Select></div>
      <div className="col-auto"><button className="btn btn-primary">Search users</button></div>
    </form>
    <QueryState query={query}>{(data) => <>{data.items.length ? <div className="table-responsive"><table className="table align-middle">
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account</th><th>Actions</th></tr></thead>
      <tbody>{data.items.map((user) => <tr key={user.id}><th scope="row">{user.name}</th><td>{user.email}</td>
        <td className="text-capitalize">{user.role}</td><td>{user.isActive ? 'Active' : 'Inactive'}</td><td>
          <details><summary>Edit account</summary><UserEdit key={user.role + String(user.isActive)} user={user} /></details>
        </td></tr>)}</tbody></table></div> : <Empty />}
      <Pagination data={data} onPage={(page) => setParams({ ...params, page })} />
    </>}</QueryState>
  </section>;
}

function Registry({ resource }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [q, setQ] = useState('');
  const [routeId, setRoute] = useState('');
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(null);
  const [revision, setRevision] = useState(0);
  const receipts = useReceipts('registry.' + resource, user.id);
  const params = compact({ q, page });
  const read = resource === 'buses' ? operations.fleet : transport[resource];
  const query = useData([resource === 'buses' ? 'fleet' : resource, 'admin', params, routeId], (signal) =>
    resource === 'schedules' ? transport.schedules(routeId, { page }, signal) : read(params, signal),
  { enabled: resource !== 'fares' && (resource !== 'schedules' || Boolean(routeId)) });
  const detail = useData(['route', selection?.record?._id], (signal) =>
    transport.route(selection.record._id, undefined, signal), { enabled: resource === 'routes' && Boolean(selection?.listed) });
  const itemLabel = (item) => resource === 'schedules' ? item.departureTime + ' · Trip order ' + item.tripOrder :
    resource === 'fares' ? item.sourceLabel : labels[resource](item, language);
  const onSaved = (record) => {
    receipts.add({ id: entityId(record), label: itemLabel(record) });
    setSelection(null);
  };
  function choose(value) { setRevision((current) => current + 1); setSelection(value); }

  return <>
    <div className="card p-3 mb-3">
      <div className="d-flex justify-content-between align-items-center gap-2"><h2 className="h5">{tabs.find(([key]) => key === resource)[1]}</h2>
        <button className="btn btn-primary" onClick={() => choose({ record: {} })}>New record</button></div>
      {resource === 'schedules' && <ResourcePicker label="Schedule route" resource="routes" value={routeId} onChange={(id) => { setRoute(id); setPage(1); }} />}
      {!['schedules', 'fares'].includes(resource) && <form className="d-flex gap-2 align-items-end"
        onSubmit={(event) => { event.preventDefault(); setQ(formData(event).q.trim()); setPage(1); }}>
        <div className="flex-grow-1"><Field label="Search records" name="q" maxLength={80} /></div><button className="btn btn-outline-primary">Search</button>
      </form>}
      {resource !== 'fares' && (resource !== 'schedules' || routeId) && <div className="mt-3"><QueryState query={query}>{(data) => <>
        {data.items.length ? <div className="table-responsive"><table className="table align-middle mb-0">
          <thead><tr><th>Record</th><th>Details</th><th>Actions</th></tr></thead><tbody>
            {data.items.map((item) => <tr key={entityId(item)}><th scope="row">{itemLabel(item)}</th>
              <td>{item.operator ?? item.district ?? (item.trip ? human(item.trip.departureStatus) : 'Timetable template')}</td>
              <td><button className="btn btn-sm btn-outline-primary" aria-label={'Edit ' + itemLabel(item)}
                onClick={() => choose({ record: item, listed: true })}>Edit</button></td>
            </tr>)}
          </tbody></table></div> : <Empty />}
        <Pagination data={data} onPage={setPage} />
      </>}</QueryState></div>}
    </div>
    {selection && <>
      <button className="btn btn-outline-secondary mb-2" onClick={() => setSelection(null)}>Close editor</button>
      {resource === 'routes' && selection.listed ? <QueryState query={detail}>{(record) =>
        <RegistryForm key={revision} resource={resource} record={record} scheduleRoute={routeId} onSaved={onSaved} />}</QueryState>
        : <RegistryForm key={revision} resource={resource} record={selection.record} scheduleRoute={routeId} onSaved={onSaved} />}
    </>}
    {resource !== 'buses' && <section className="card p-3"><h2 className="h5">Records saved in this browser</h2>
      <p className="text-secondary">{resource === 'fares' ? 'The backend provides fare writes and passenger fare estimates. This history keeps the records you save here available for editing.'
        : 'Use this history to update records that no longer appear in the active registry. Enter only the fields you want to change.'}</p>
      {receipts.items.length ? <div className="list-group">{receipts.items.map((item) => <button key={item.id} type="button"
        className="list-group-item list-group-item-action" onClick={() => choose({ record: { _id: item.id } })}>{item.label}</button>)}</div>
        : <Empty>No records saved in this browser.</Empty>}
    </section>}
  </>;
}

export default function Admin({ extra }) {
  const [tab, setTab] = useState('users');
  return <><h1>Administration</h1><p><Link to="/operations">Open transport operations</Link></p>
    <Tabs options={tabs} value={tab} onChange={setTab} label="Administrative views" />
    {tab === 'users' ? <Users /> : <Registry key={tab} resource={tab} />}
    {extra}
  </>;
}
