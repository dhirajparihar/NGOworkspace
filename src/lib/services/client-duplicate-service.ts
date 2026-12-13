import { Types } from 'mongoose';
import { Client } from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import {
  ClientContactsSource,
  getAllNormalizedClientPhones,
} from '@/lib/clients/contact-helpers';

/**
 * Checks whether creating or updating a Client/Lead would duplicate an existing record
 * by Name (exact case-insensitive, or Name + Phone for unnamed Leads) OR by any
 * normalized 10-digit mobile number across `phone` and `contacts[].phones[].number`.
 */
export async function assertNoDuplicateClient(params: {
  excludeId?: string;
  name?: string;
  phone?: string;
  contacts?: ClientContactsSource['contacts'];
  isUnnamedLead?: boolean;
}): Promise<void> {
  const idFilter =
    params.excludeId && Types.ObjectId.isValid(params.excludeId)
      ? { _id: { $ne: new Types.ObjectId(params.excludeId) } }
      : {};

  // 1. Check duplicate mobile numbers across primary phone and structured contacts
  const incomingPhones = getAllNormalizedClientPhones({
    phone: params.phone,
    contacts: params.contacts,
  });

  if (incomingPhones.length > 0) {
    const rxList = incomingPhones.map(
      (digits10) => new RegExp(digits10.split('').join('[^0-9]*'))
    );
    const phoneCandidates = await Client.find({
      ...idFilter,
      $or: [{ phone: { $in: rxList } }, { 'contacts.phones.number': { $in: rxList } }],
    })
      .select('name contactPerson clientType phone contacts')
      .lean();

    for (const candidate of phoneCandidates) {
      const candidatePhones = getAllNormalizedClientPhones(candidate);
      const matched = incomingPhones.find((num) => candidatePhones.includes(num));
      if (matched) {
        const displayName = candidate.name || candidate.contactPerson || 'Existing record';
        const kindLabel = candidate.clientType === 'LEAD' ? 'lead' : 'client';
        throw new ApiError(
          409,
          'DUPLICATE_CLIENT',
          `A ${kindLabel} ("${displayName}") already uses mobile number ${matched}.`
        );
      }
    }
  }

  // 2. Check duplicate name
  const trimmedName = (params.name || '').trim();
  if (!trimmedName) return;

  const escapedName = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const firstRawPhone = (params.phone || '').trim();
  const duplicateQuery =
    params.isUnnamedLead && firstRawPhone
      ? { ...idFilter, name: new RegExp(`^${escapedName}$`, 'i'), phone: firstRawPhone }
      : { ...idFilter, name: new RegExp(`^${escapedName}$`, 'i') };

  const duplicate = await Client.findOne(duplicateQuery).select('name').lean();
  if (duplicate) {
    throw new ApiError(
      409,
      params.excludeId ? 'CLIENT_EXISTS' : 'DUPLICATE_CLIENT',
      params.excludeId
        ? 'Another NGO / client with this name already exists.'
        : `A client named "${duplicate.name}" already exists.`
    );
  }
}
