import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IconName } from '../../shared/components/icon/icon.component';
import { ApiError } from '../../shared/models/api-response';
import { SubcaseAction } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { ConfirmService } from '../../shared/services/confirm.service';
import { CaseDetail } from './case.models';

export interface SubcaseActionTarget {
  caseId: string;
  caseNumber: string;
  subcaseId: string;
  subcaseName: string;
  rowVersion: string;
}

export type ActionOutcome = { done: true; detail: CaseDetail } | { done: false; error?: string };

// One place for the subcase workflow UI (case detail and queue): confirmation, reason prompt, API call.
@Injectable({ providedIn: 'root' })
export class SubcaseActionsService {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);

  label(a: SubcaseAction): string {
    return { Start: 'Start', Approve: 'Approve', Return: 'Return to applicant', Reject: 'Reject', Reassign: 'Reassign' }[a];
  }

  icon(a: SubcaseAction): IconName {
    return ({ Start: 'arrow-right', Approve: 'check', Return: 'arrow-left', Reject: 'ban', Reassign: 'user-check' } as const)[a];
  }

  variant(a: SubcaseAction): 'primary' | 'outline' | 'danger' {
    return a === SubcaseAction.Start || a === SubcaseAction.Approve ? 'primary' : a === SubcaseAction.Reject ? 'danger' : 'outline';
  }

  verb(a: SubcaseAction): string {
    return { Start: 'started', Approve: 'approved', Return: 'returned to the applicant', Reject: 'rejected', Reassign: 'assigned' }[a];
  }

  /**
   * Runs an action. Start goes straight through (errors come back in the outcome);
   * the others confirm or ask for a reason first, and show their errors inside the alert.
   */
  async run(t: SubcaseActionTarget, action: SubcaseAction): Promise<ActionOutcome> {
    let detail: CaseDetail | null = null;
    const send = async (note: string | null) => {
      detail = await firstValueFrom(
        this.api.post<CaseDetail>(
          `/v1/cases/${encodeURIComponent(t.caseId)}/subcases/${encodeURIComponent(t.subcaseId)}/actions`,
          { action, note, rowVersion: t.rowVersion },
        ),
      );
    };
    const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : 'Could not update the subcase.');

    if (action === SubcaseAction.Start) {
      try {
        await send(null);
      } catch (e) {
        return { done: false, error: errorMessage(e) };
      }
    } else if (action === SubcaseAction.Approve) {
      await this.confirm.confirmAction({
        title: `Approve ${t.subcaseName}?`,
        text: `${t.caseNumber} · The next step opens once every subcase of this step is approved.`,
        confirmText: 'Approve',
        tone: 'primary',
        action: () => send(null),
        errorMessage,
      });
    } else {
      const reject = action === SubcaseAction.Reject;
      await this.confirm.promptNote({
        title: reject ? `Reject ${t.caseNumber}?` : `Return ${t.subcaseName} to the applicant?`,
        text: reject
          ? 'Rejecting ends the whole case and cancels its remaining subcases.'
          : `${t.caseNumber} · The case waits on the applicant until a handler starts this subcase again.`,
        inputLabel: reject ? 'Reason for rejecting' : 'What the applicant needs to do or bring',
        confirmText: reject ? 'Reject case' : 'Return',
        tone: reject ? 'danger' : 'primary',
        requiredMessage: reject ? 'Give the reason for rejecting.' : 'Say what the applicant needs to do.',
        action: (note) => send(note),
        errorMessage,
      });
    }
    return detail ? { done: true, detail } : { done: false };
  }
}
