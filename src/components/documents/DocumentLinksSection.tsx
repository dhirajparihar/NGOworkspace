'use client';

import React, { useState } from 'react';
import { Check, Copy, Edit2, ExternalLink, Link2, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/utils';

export interface DocumentLinkDTO {
  id: string;
  taskId?: string | null;
  clientId?: string;
  name: string;
  url: string;
  docType?: string;
  uploadedByLabel: string;
  createdAt: string;
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function DocumentLinksSection({
  title,
  subtitle,
  target,
  documents,
  onDocumentsChange,
  onMutated,
  showScopeBadge = false,
  emptyMessage = 'No document links added yet.',
}: {
  title: string;
  subtitle?: string;
  target: { taskId: string } | { clientId: string };
  documents: DocumentLinkDTO[];
  onDocumentsChange: (next: DocumentLinkDTO[]) => void;
  onMutated?: () => Promise<void> | void;
  showScopeBadge?: boolean;
  emptyMessage?: string;
}) {
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName || !trimmedUrl) {
      showToast('Please enter both document name and link.', 'error');
      return;
    }

    setAdding(true);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          url: trimmedUrl,
          ...target,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to add document link.', 'error');
        return;
      }

      const created: DocumentLinkDTO = data.document;
      onDocumentsChange([created, ...documents]);
      setName('');
      setUrl('');
      showToast(`Added "${created.name}".`);
      if (onMutated) await onMutated();
    } catch {
      showToast('Network error adding document link.', 'error');
    } finally {
      setAdding(false);
    }
  }

  function startEdit(doc: DocumentLinkDTO) {
    setEditingId(doc.id);
    setEditName(doc.name);
    setEditUrl(doc.url);
  }

  async function handleSaveEdit(id: string) {
    const trimmedName = editName.trim();
    const trimmedUrl = editUrl.trim();
    if (!trimmedName || !trimmedUrl) {
      showToast('Document name and link are required.', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName, url: trimmedUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update document link.', 'error');
        return;
      }
      const updated: DocumentLinkDTO = data.document;
      onDocumentsChange(documents.map((d) => (d.id === id ? { ...d, ...updated } : d)));
      setEditingId(null);
      showToast('Document link updated.');
      if (onMutated) await onMutated();
    } catch {
      showToast('Network error updating document link.', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(doc: DocumentLinkDTO) {
    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to remove document link.', 'error');
        return;
      }
      onDocumentsChange(documents.filter((d) => d.id !== doc.id));
      if (editingId === doc.id) setEditingId(null);
      showToast(`Removed "${doc.name}".`);
      if (onMutated) await onMutated();
    } catch {
      showToast('Network error removing document link.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopy(doc: DocumentLinkDTO) {
    if (!doc.url) return;
    await navigator.clipboard.writeText(doc.url);
    showToast(`Copied link for "${doc.name}".`);
  }

  return (
    <div className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
      <div className="px-gutter-lg py-gutter-md border-b border-outline-variant space-y-gutter-md">
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">{title}</h2>
          {subtitle && (
            <p className="font-body text-body-sm text-on-surface-variant">{subtitle}</p>
          )}
        </div>

        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-gutter-sm items-end"
        >
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface-variant">
              Document Name
            </label>
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Trust Deed / Audited Balance Sheet"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface-variant">
              Document Link (Google Drive or any URL)
            </label>
            <Input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
            />
          </div>
          <Button type="submit" loading={adding}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Link</span>
          </Button>
        </form>
      </div>

      {documents.length === 0 ? (
        <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                  Document Name
                </th>
                {showScopeBadge && (
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                    Scope
                  </th>
                )}
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                  Added By
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden md:table-cell">
                  Added Date
                </th>
                <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-variant">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {documents.map((doc) => {
                const isEditing = editingId === doc.id;
                const safeHref = isSafeHttpUrl(doc.url) ? doc.url : null;

                return (
                  <tr key={doc.id} className="hover:bg-surface-container-low">
                    <td className="px-gutter-md py-gutter-sm">
                      {isEditing ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                          <Input
                            type="text"
                            aria-label="Edit document name"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                          <Input
                            type="text"
                            aria-label="Edit document link"
                            value={editUrl}
                            onChange={(e) => setEditUrl(e.target.value)}
                          />
                        </div>
                      ) : (
                        <div className="flex items-start gap-gutter-sm min-w-0">
                          <Link2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="font-label text-label-lg text-on-surface truncate">
                              {doc.name}
                            </div>
                            {doc.url ? (
                              <div className="font-mono text-mono-sm text-outline truncate max-w-md">
                                {doc.url}
                              </div>
                            ) : (
                              <div className="font-body text-body-sm text-outline">
                                Legacy file entry (no link)
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </td>

                    {showScopeBadge && (
                      <td className="px-gutter-md py-gutter-sm hidden sm:table-cell whitespace-nowrap">
                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                          {doc.taskId ? 'Task Link' : 'Client Link'}
                        </span>
                      </td>
                    )}

                    <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant whitespace-nowrap">
                      {doc.uploadedByLabel}
                    </td>

                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-outline tabular-nums whitespace-nowrap hidden md:table-cell">
                      {formatDate(doc.createdAt)}
                    </td>

                    <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            loading={savingEdit}
                            onClick={() => handleSaveEdit(doc.id)}
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Save</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingId(null)}
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {safeHref && (
                            <>
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-primary hover:bg-surface-container-low font-label text-label-md"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Open</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopy(doc)}
                                aria-label={`Copy link for ${doc.name}`}
                                className="inline-flex items-center justify-center p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(doc)}
                            aria-label={`Edit ${doc.name}`}
                            className="inline-flex items-center justify-center p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                          >
                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={() => handleDelete(doc)}
                            aria-label={`Delete ${doc.name}`}
                            className="inline-flex items-center justify-center p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-error hover:bg-error-container/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
