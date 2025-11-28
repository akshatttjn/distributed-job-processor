import React, { useEffect, useState, type JSX } from 'react';
import axios from 'axios';

type Job = {
  id: string;
  tenantId: string;
  payload: any;
  status: string;
  attempts: number;
  maxAttempts: number;
  queuedAt: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  lastError?: string | null;
};

export default function App(): JSX.Element {
  const [tenantId, setTenantId] = useState<string>("t1");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dlq, setDlq] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [newPayload, setNewPayload] = useState<string>('{"task":"demo"}');
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("");


  const BACKEND =
    (import.meta.env.VITE_BACKEND_URL as string) || "http://localhost:3000";

  //
  // FETCH JOBS + DLQ
  //
  async function fetchJobs() {
    try {
      setLoading(true);

      const listJobs = await axios.get(`${BACKEND}/jobs`, {
        params: {
          tenantId,
          status: filterStatus || undefined
        }
      });
      
      setJobs(listJobs.data || []);

      const dlqRes = await axios.get(`${BACKEND}/jobs/dlq`);
      setDlq(dlqRes.data || []);

      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  //
  // POLLING
  //
  useEffect(() => {
    fetchJobs();
    const id = setInterval(fetchJobs, 3000);
    return () => clearInterval(id);
  }, [tenantId, filterStatus]);   // ← add filterStatus
  

  //
  // SUBMIT JOB
  //
  async function submitJob() {
    try {
      const payload = JSON.parse(newPayload);

      await axios.post(`${BACKEND}/jobs`, {
        tenantId,
        payload
      });

      setError(null);
      fetchJobs();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message);
    }
  }

  //
  // RETRY DLQ JOB
  //
  async function retryDlq(id: string) {
    try {
      await axios.post(`${BACKEND}/jobs/dlq/${id}/retry`);
      fetchJobs();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message);
    }
  }

  //
  // DELETE DLQ JOB
  //
  async function deleteDlq(id: string) {
    try {
      await axios.delete(`${BACKEND}/jobs/dlq/${id}`);
      fetchJobs();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message);
    }
  }

  //
  // JOB STATUS COUNTS
  //
  const counts = jobs.reduce((acc, j) => {
    acc[j.status] = (acc[j.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  //
  // RENDER UI
  //
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold">Distributed Job Queue Dashboard</h1>

          <div className="flex items-center gap-3">
            <label className="text-sm">Tenant:</label>
            <input
              className="border p-1 rounded"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm">Filter:</label>
            <select
              className="border p-1 rounded"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="RUNNING">Running</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
              <option value="DLQ">DLQ</option>
            </select>
          </div>

        </header>

        {/* STATUS CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="p-4 bg-white rounded shadow">
            <div className="text-sm text-gray-500">Pending</div>
            <div className="text-3xl font-bold">{counts["PENDING"] || 0}</div>
          </div>
          <div className="p-4 bg-white rounded shadow">
            <div className="text-sm text-gray-500">Running</div>
            <div className="text-3xl font-bold">{counts["RUNNING"] || 0}</div>
          </div>
          <div className="p-4 bg-white rounded shadow">
            <div className="text-sm text-gray-500">Completed</div>
            <div className="text-3xl font-bold">{counts["COMPLETED"] || 0}</div>
          </div>
        </section>

        {/* SUBMIT JOB */}
        <section className="mb-6 p-4 bg-white rounded shadow">
          <h2 className="font-semibold mb-2">Submit Job</h2>

          <div className="flex flex-col md:flex-row gap-2">
            <textarea
              className="flex-1 border rounded p-2"
              rows={3}
              value={newPayload}
              onChange={(e) => setNewPayload(e.target.value)}
            />

            <button
              onClick={submitJob}
              className="px-4 py-2 bg-blue-600 text-white rounded"
            >
              Submit
            </button>
          </div>

          {error && <div className="mt-2 text-red-600">{error}</div>}
        </section>

        {/* JOB LIST */}
        <section className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* JOBS */}
          <div className="bg-white rounded shadow p-4">
            <h3 className="font-semibold mb-2">Jobs</h3>

            {loading ? (
              <div>Loading...</div>
            ) : (
              <div className="space-y-2">
                {jobs.length === 0 && (
                  <div className="text-sm text-gray-500">No jobs yet</div>
                )}

                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="border p-2 rounded flex justify-between items-start"
                  >
                    <div>
                      <div className="font-medium">{job.id}</div>
                      <div className="text-sm text-gray-500">
                        {job.status} • attempts {job.attempts}/{job.maxAttempts}
                      </div>

                      <pre className="text-xs mt-2 bg-gray-100 p-2 rounded">
                        {JSON.stringify(job.payload, null, 2)}
                      </pre>

                      {job.lastError && (
                        <div className="text-red-600 mt-1">
                          Error: {job.lastError}
                        </div>
                      )}
                    </div>

                    <div className="text-right text-xs">
                      <div className="text-gray-500">
                        queued: {new Date(job.queuedAt).toLocaleString()}
                      </div>
                      {job.startedAt && (
                        <div className="text-gray-500">
                          started: {new Date(job.startedAt).toLocaleString()}
                        </div>
                      )}
                      {job.finishedAt && (
                        <div className="text-gray-500">
                          finished: {new Date(job.finishedAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* DLQ */}
          <div className="bg-white rounded shadow p-4">
            <h3 className="font-semibold mb-2">Dead Letter Queue (DLQ)</h3>

            {dlq.length === 0 && (
              <div className="text-sm text-gray-500">No DLQ items</div>
            )}

            <div className="space-y-2">
              {dlq.map((j) => (
                <div key={j.id} className="border p-2 rounded">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-medium">{j.id}</div>
                      <div className="text-sm text-gray-500">
                        {j.status} • attempts {j.attempts}/{j.maxAttempts}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => retryDlq(j.id)}
                        className="px-3 py-1 bg-green-600 text-white rounded text-sm"
                      >
                        Retry
                      </button>

                      <button
                        onClick={() => deleteDlq(j.id)}
                        className="px-3 py-1 bg-red-600 text-white rounded text-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <pre className="text-xs mt-2 bg-gray-100 p-2 rounded">
                    {JSON.stringify(j.payload, null, 2)}
                  </pre>

                  {j.lastError && (
                    <div className="text-red-600 mt-1">
                      Error: {j.lastError}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        <footer className="text-center text-sm text-gray-500 mt-6">
          Polling every 3s — switch to WebSockets for true real-time
        </footer>
      </div>
    </div>
  );
}
