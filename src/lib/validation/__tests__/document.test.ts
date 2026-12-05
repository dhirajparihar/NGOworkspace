import { describe, expect, it } from 'vitest';
import {
  createDocumentLinkSchema,
  normalizeWebUrl,
  updateDocumentLinkSchema,
} from '../document';

describe('Document link validation', () => {
  it('accepts Google Drive links and any valid http/https links', () => {
    const drive = createDocumentLinkSchema.safeParse({
      name: 'Trust Deed PDF',
      url: 'https://drive.google.com/file/d/123/view?usp=sharing',
      taskId: '507f1f77bcf86cd799439011',
    });
    expect(drive.success).toBe(true);

    const bareHost = createDocumentLinkSchema.safeParse({
      name: 'Darpan Portal Record',
      url: 'ngodarpan.gov.in/index.php/home',
      clientId: '507f1f77bcf86cd799439012',
    });
    expect(bareHost.success).toBe(true);
    if (bareHost.success) {
      expect(bareHost.data.url).toBe('https://ngodarpan.gov.in/index.php/home');
    }
  });

  it('requires name, valid web URL, and either taskId or clientId', () => {
    expect(
      createDocumentLinkSchema.safeParse({
        name: 'Missing Target',
        url: 'https://example.com/doc',
      }).success
    ).toBe(false);

    expect(
      createDocumentLinkSchema.safeParse({
        name: 'Unsafe Scheme',
        url: 'javascript:alert(1)',
        taskId: '507f1f77bcf86cd799439011',
      }).success
    ).toBe(false);

    expect(normalizeWebUrl('C:\\Users\\test\\file.pdf')).toBeNull();
    expect(normalizeWebUrl('data:text/html,<script>')).toBeNull();
  });

  it('validates partial document link updates', () => {
    expect(updateDocumentLinkSchema.safeParse({}).success).toBe(false);
    const ok = updateDocumentLinkSchema.safeParse({
      name: 'Updated Name',
      url: 'https://docs.google.com/document/d/abc/edit',
    });
    expect(ok.success).toBe(true);
  });
});
