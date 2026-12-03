'use client';

import React, { useState } from 'react';
import { CheckCircle2, FileText, Layers, Upload } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/utils';
import { TaskStatus } from '@/models/constants';

export interface PortalTaskDTO {
  id: string;
  code: string;
  title: string;
  serviceName: string;
  status: TaskStatus;
  dueDate: string;
  documents: Array<{ id: string; fileName: string; createdAt: string }>;
}

export function ClientPortalView({
  token,
  clientName,
  contactPerson,
  initialTasks,
}: {
  token: string;
  clientName: string;
  contactPerson: string;
  initialTasks: PortalTaskDTO[];
}) {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<PortalTaskDTO[]>(initialTasks);
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);

  async function handleUpload(taskId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingTaskId(taskId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('taskId', taskId);

      const res = await fetch(`/api/portal/${encodeURIComponent(token)}/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Upload failed.', 'error');
        return;
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: t.status === 'AWAITING_CLIENT' ? 'IN_PROGRESS' : t.status,
                documents: [
                  {
                    id: data.document.id,
                    fileName: data.document.fileName,
                    createdAt: data.document.createdAt,
                  },
                  ...t.documents,
                ],
              }
            : t
        )
      );
      showToast(`Uploaded ${data.document.fileName} securely.`);
    } finally {
      setUploadingTaskId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="h-[56px] px-gutter-lg lg:px-gutter-xl border-b border-outline-variant bg-surface flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-headline text-headline-sm text-on-surface">
            NGO Workspace · Client Portal
          </span>
        </div>
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Verified Upload Link</span>
        </span>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-gutter-lg lg:p-gutter-xl space-y-gutter-xl">
        <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-1">
          <h1 className="font-headline text-headline-lg text-on-surface">{clientName}</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Welcome{contactPerson ? `, ${contactPerson}` : ''}. Track active compliance deliverables
            and securely upload requested documents below.
          </p>
        </section>

        <section className="space-y-gutter-md">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Active &amp; Recent Deliverables ({tasks.length})
          </h2>

          {tasks.length === 0 ? (
            <div className="rounded-lg border border-outline-variant bg-surface p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
              No active deliverables are currently open for your organization.
            </div>
          ) : (
            <div className="space-y-gutter-md">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="font-mono text-mono-sm text-outline">{t.code}</span>
                        <StatusBadge status={t.status} />
                      </div>
                      <h3 className="font-headline text-headline-sm text-on-surface">{t.title}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {t.serviceName} · Target Date: {formatDate(t.dueDate)}
                      </p>
                    </div>

                    {t.status !== 'COMPLETED' && (
                      <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 cursor-pointer shrink-0">
                        <Upload className="w-4 h-4" />
                        <span>
                          {uploadingTaskId === t.id ? 'Uploading...' : 'Upload Document'}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.xlsx,.xls,.docx,.doc,.csv,.png,.jpg,.jpeg"
                          disabled={uploadingTaskId === t.id}
                          onChange={(e) => handleUpload(t.id, e)}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>

                  {t.documents.length > 0 && (
                    <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-xs">
                      <span className="font-label text-label-sm text-outline uppercase">
                        Uploaded Files
                      </span>
                      <ul className="space-y-1">
                        {t.documents.map((d) => (
                          <li
                            key={d.id}
                            className="flex items-center justify-between text-body-sm text-on-surface"
                          >
                            <span className="flex items-center gap-gutter-xs">
                              <FileText className="w-3.5 h-3.5 text-primary" />
                              <span>{d.fileName}</span>
                            </span>
                            <span className="text-outline tabular-nums">
                              {formatDate(d.createdAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
