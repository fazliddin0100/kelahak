'use client';

import {
  canForwardReviewerSign,
  findQueueEntryForUser,
  isLastExecutorReadyForWorkFile,
} from '@/lib/forwardQueue';
import { canUserEditOwnDocument } from '@/lib/documentEditRules';
import {
  canCommanderReviewEdit,
  canOwnerLinkToNomeklatura,
  canOwnerSubmitToKotibiyat,
  isDocumentInWorkFile,
} from '@/lib/documentLifecycle';
import {
  isDocumentLinkedToNomeklatura,
  isUserAuthorSigned,
} from '@/lib/documentWorkflow';
import { isCommanderApproved } from '@/lib/documentLifecycle';
import { DocumentActionRoleGroup } from '@/lib/documentActionRole';
import { resolveIdReference } from '@/lib/resolveIdReference';
import { DocumentType } from '@/types/document';
import { DocumentStatus } from '@/types/document-status.enum';
import { useMemo } from 'react';
import { DRAFT_STATUSES, NON_EDITABLE_STATUSES } from './constants';
import type { DocumentActionPermissions } from './types';
import type { UseDocumentActionsOptions } from './types';

export function useDocumentActionPermissions({
  document,
  roleGroup,
  currentUserId,
  staffProvince,
}: UseDocumentActionsOptions): DocumentActionPermissions {
  return useMemo(() => {
    const status = document.status as DocumentStatus;
    const terminal = NON_EDITABLE_STATUSES.includes(status);
    const inWorkFile = isDocumentInWorkFile(document);
    const linked =
      isDocumentLinkedToNomeklatura(document) || inWorkFile;

    const forwarderId = resolveIdReference(document.forwardedBy);
    const isForwarder =
      !!currentUserId && !!forwarderId && forwarderId === currentUserId;
    const commanderBosSigned =
      document.bosSigned?.hasSigned === true &&
      resolveIdReference(
        (document.bosSigned as { userId?: unknown; user?: { userId?: unknown } })
          ?.userId ?? document.bosSigned?.user?.userId
      ) === currentUserId;

    const forwardQueueEntry =
      currentUserId ?
        findQueueEntryForUser(document, currentUserId)
      : undefined;

    const hasSignedPartyForCurrentUser = (value: unknown): boolean => {
      if (!currentUserId || !value) return false;
      if (Array.isArray(value)) {
        return value.some(hasSignedPartyForCurrentUser);
      }
      if (typeof value !== 'object') return false;
      const signer = value as {
        userId?: unknown;
        user?: { userId?: unknown };
        hasSigned?: boolean;
      };
      return (
        signer.hasSigned === true &&
        resolveIdReference(signer.userId ?? signer.user?.userId) === currentUserId
      );
    };
    /** Joriy user imzolashi kerak bo'lgan, lekin hali imzolanmagan joy bormi (muallif, yuboruvchi, kelishuvchi...) */
    const hasUnsignedPartyForCurrentUser = (value: unknown): boolean => {
      if (!currentUserId || !value) return false;
      if (Array.isArray(value)) return value.some(hasUnsignedPartyForCurrentUser);
      if (typeof value !== 'object') return false;
      const signer = value as { userId?: unknown; user?: { userId?: unknown }; hasSigned?: boolean };
      return (
        signer.hasSigned !== true &&
        resolveIdReference(signer.userId ?? signer.user?.userId) === currentUserId
      );
    };
    const currentUserHasUnsigned =
      hasUnsignedPartyForCurrentUser(document.author) ||
      hasUnsignedPartyForCurrentUser(document.sender) ||
      hasUnsignedPartyForCurrentUser(document.approvers);

    const currentUserHasSigned =
      !!forwardQueueEntry?.hasSigned ||
      hasSignedPartyForCurrentUser(document.author) ||
      hasSignedPartyForCurrentUser(document.sender) ||
      hasSignedPartyForCurrentUser(document.approvers) ||
      hasSignedPartyForCurrentUser(document.receiver) ||
      (roleGroup === 'kotibiyat' && commanderBosSigned);
    // Imzo tugadi = user imzolashi kerak bo'lgan hamma joyda imzosi bor
    const signCompleted =
      roleGroup === 'commander' ? commanderBosSigned : currentUserHasSigned && !currentUserHasUnsigned;

    const canForwardReviewSign =
      !!currentUserId &&
      !!forwardQueueEntry &&
      !forwardQueueEntry.hasSigned &&
      canForwardReviewerSign(document, currentUserId);

    if (inWorkFile) {
      return {
        canEdit: false,
        canSign: false,
        signCompleted: false,
        canSignLabel: 'Imzolash',
        canRegister: false,
        canBack: false,
        canSend: true,
        sendLabel: 'Ko‘rish uchun yuborish',
        canLinkNomeklatura: false,
        nomeklaturaLabel: 'Ish jildda',
        forwardReviewOnly: false,
        workFileShareOnly: true,
      };
    }

    if (canForwardReviewSign) {
      return {
        canEdit: false,
        canSign: true,
        signCompleted: false,
        canSignLabel: 'Tanishdim (imzolash)',
        canRegister: false,
        canBack: false,
        canSend: true,
        sendLabel: 'Ko‘rish uchun yuborish',
        canLinkNomeklatura: false,
        nomeklaturaLabel: 'Ish jildga tikish',
        forwardReviewOnly: true,
        workFileShareOnly: false,
      };
    }

    const canEditOwn = canUserEditOwnDocument(document, currentUserId);
    const ownerId = resolveIdReference(document.owner);
    const isOwner = !!currentUserId && ownerId === currentUserId;
    const canSubmitKotibiyat =
      isOwner && canOwnerSubmitToKotibiyat(document);
    const canLinkWorkFile =
      (isOwner && canOwnerLinkToNomeklatura(document)) ||
      (!!currentUserId && !linked && isLastExecutorReadyForWorkFile(document, currentUserId));

    if (roleGroup === 'kotibiyat') {
      return {
        canEdit: canEditOwn,
        canSign: !terminal && (currentUserHasUnsigned || !currentUserHasSigned),
        signCompleted: signCompleted,
        canSignLabel: 'Imzolash',
        canRegister:
          status !== DocumentStatus.REGISTERED &&
          status !== DocumentStatus.ACCEPTED,
        canBack: !terminal,
        canSend: true,
        sendLabel: 'Ko‘rish uchun yuborish',
        canLinkNomeklatura: !linked,
        nomeklaturaLabel:
          linked ? 'Ish jildga biriktirilgan' : 'Ish jildga tikish',
        forwardReviewOnly: false,
        workFileShareOnly: false,
      };
    }

    const draftEdit = DRAFT_STATUSES.includes(status);

    /** Komandir `document-open` da imzolash doim ko‘rinadi (API holatni tekshiradi) */
    const commanderSign =
      roleGroup === 'commander' &&
      !commanderBosSigned &&
      !isCommanderApproved(document) &&
      !terminal;

    // Egasi: imzolashi kerak bo'lgan barcha joylarda imzosi bo'lguncha tugma faol
    const defaultSign =
      isOwner &&
      !terminal &&
      !commanderBosSigned &&
      !isCommanderApproved(document) &&
      ((!isUserAuthorSigned(document) &&
        (draftEdit || status === DocumentStatus.CREATED || status === DocumentStatus.YANGI)) ||
        currentUserHasUnsigned);

    const commanderCanEdit =
      roleGroup === 'commander' &&
      canCommanderReviewEdit(document, currentUserId);

    return {
      canEdit: canEditOwn || commanderCanEdit,
      canSign: commanderSign || defaultSign,
      signCompleted: signCompleted,
      canSignLabel: roleGroup === 'commander' ? 'Imzolash (tasdiq)' : 'Imzolash',
      canRegister: false,
      canBack: roleGroup === 'commander' && !terminal && !commanderBosSigned,
      canSend: canSubmitKotibiyat,
      sendLabel: 'Kotibiyatga yuborish',
      canLinkNomeklatura: canLinkWorkFile,
      nomeklaturaLabel:
        inWorkFile || linked ?
          'Ish jildda'
        : 'Ish jildga yuborish',
      forwardReviewOnly: false,
      workFileShareOnly: false,
    };
  }, [document, roleGroup, currentUserId, staffProvince]);
}
