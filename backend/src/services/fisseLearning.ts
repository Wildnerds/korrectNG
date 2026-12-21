import type { IFisseMessage } from '../models/FisseConversation';
import type { IFisseLearningMessage } from '../models/FisseLearningInsight';

function anonymizeText(value: string) {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email removed]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone or ID removed]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]')
    .replace(
      /\b(?:my address is|home address:?)\s*[^,\n;]{4,120}/gi,
      '[address removed]'
    )
    .replace(
      /\b\d{1,5}\s+[\w.-]+(?:\s+[\w.-]+){0,4}\s+(?:street|st|road|rd|avenue|ave|close|crescent|lane|drive|estate)\b[^,\n;]*/gi,
      '[address removed]'
    )
    .replace(
      /\b(?:my name is|call me|name:)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/gi,
      '[name removed]'
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

export function anonymizeFisseMessages(messages: IFisseMessage[]): IFisseLearningMessage[] {
  return messages
    .slice(-30)
    .map((message) => ({
      role: message.role,
      content: anonymizeText(message.content),
    }))
    .filter((message) => message.content.length > 0);
}
