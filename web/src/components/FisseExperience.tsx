'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { LOCATIONS } from '@korrectng/shared';

interface Recommendation {
  _id: string;
  businessName: string;
  slug: string;
  location: string;
  averageRating: number;
  totalReviews: number;
  trade?: string;
  category?: string;
}

interface FisseSource {
  title: string;
  url: string;
}

interface FisseResult {
  category: string;
  intent?: 'installation' | 'repair' | 'materials' | 'project' | 'maintenance' | 'question' | 'clarify';
  trade?: string;
  merchantCategory?: string;
  emergency: boolean;
  diyPossible: boolean;
  professionalsRequested?: boolean;
  message: string;
  solutions: string[];
  clarifyingQuestion?: string | null;
  sources?: FisseSource[];
  imageAnalyzed?: boolean;
  artisans: Recommendation[];
  merchants: Recommendation[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  data?: FisseResult;
  imageDataUrl?: string;
}

interface FisseImageAttachment {
  dataUrl: string;
  name: string;
}

const MAX_FISSE_IMAGE_BYTES = 4 * 1024 * 1024;
const FISSE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read this image.'));
    };
    reader.onerror = () => reject(new Error('Could not read this image.'));
    reader.readAsDataURL(file);
  });
}

interface ConversationSummary {
  _id: string;
  title: string;
  category?: string;
  updatedAt: string;
  lastMessage: string;
}

interface ConversationDetail {
  _id: string;
  title: string;
  problem: string;
  symptoms: string;
  learningConsent?: boolean;
  location?: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    data?: unknown;
  }>;
  lastResult?: unknown;
}

interface Props {
  compact?: boolean;
  autoOpen?: boolean;
  dense?: boolean;
}

const QUICK_PROBLEMS = [
  'No electricity',
  'Water is leaking',
  'My AC is not cooling',
  'My car broke down',
  'I need building materials',
];

function isGreetingOnly(message: string) {
  const normalized = message.toLowerCase().replace(/[.,!?]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:(?:hi|hello|hey|hiya|howdy)(?: (?:there|fisse))?|good (?:morning|afternoon|evening|day)|how are you)$/.test(normalized);
}

function isSolarInstallationRequest(message: string) {
  const mentionsSolar = /\b(?:solar|photovoltaic)\b/i.test(message);
  const requestsInstallation = /\b(?:install(?:ed|ing|ation)?|set[ -]?up|setup|put up|mount(?:ing)?|upgrade)\b/i.test(message);
  const describesFault = /\b(?:not working|stopped working|not charging|fault|error|warning|smoke|burning|sparking|overheating|swollen battery|battery swelling)\b/i.test(message);
  return mentionsSolar && requestsInstallation && !describesFault;
}

function isProfessionalRequest(message: string) {
  const asksForHelp = /\b(?:find|recommend|show|connect|hire|book|get|need|want|looking for)\b/i.test(message);
  const namesAProvider = /\b(?:professional|artisan|electrician|plumber|carpenter|mechanic|technician|installer|contractor|repairer|merchant)\b/i.test(message);
  return asksForHelp && namesAProvider;
}

function renderCitedMessage(content: string, sources: FisseSource[]) {
  const markdown = content.replace(/\^(\d+)\^/g, (citation, index: string) => {
    const source = sources[Number(index) - 1];
    return source ? `[${index}](<${source.url}>)` : '';
  });

  return (
    <ReactMarkdown
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="font-normal">{children}</li>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-green underline">
            {children}
          </a>
        ),
      }}
    >
      {markdown}
    </ReactMarkdown>
  );
}

function isFisseResult(value: unknown): value is FisseResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<FisseResult>;
  return (
    typeof result.category === 'string' &&
    typeof result.emergency === 'boolean' &&
    typeof result.diyPossible === 'boolean' &&
    typeof result.message === 'string' &&
    (result.imageAnalyzed === undefined || typeof result.imageAnalyzed === 'boolean') &&
    Array.isArray(result.solutions) &&
    Array.isArray(result.artisans) &&
    Array.isArray(result.merchants) &&
    (result.sources === undefined ||
      (Array.isArray(result.sources) &&
        result.sources.every((source) =>
          typeof source?.title === 'string' &&
          typeof source.url === 'string' &&
          source.url.startsWith('https://')
        ))) &&
    (result.intent === undefined || result.intent === 'installation' || result.intent === 'repair' || result.intent === 'materials' || result.intent === 'project' || result.intent === 'maintenance' || result.intent === 'question' || result.intent === 'clarify')
  );
}

function getFisseHistory(messages: ChatMessage[]) {
  return messages.slice(-12).map((message) => {
    const clarifyingQuestion =
      message.role === 'assistant' ? message.data?.clarifyingQuestion : null;
    return {
      role: message.role,
      content: clarifyingQuestion
        ? `${message.content}\nClarifying question asked: ${clarifyingQuestion}`
        : message.content,
    };
  });
}

export default function FisseExperience({ compact = false, autoOpen = false, dense = false }: Props) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [open, setOpen] = useState(!compact || autoOpen);
  const [step, setStep] = useState<'problem' | 'symptoms' | 'location' | 'result' | 'resolved'>('problem');
  const [problem, setProblem] = useState('');
  const [hasStartedChat, setHasStartedChat] = useState(false);
  const [symptoms, setSymptoms] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FisseResult | null>(null);
  const [professionalsRequested, setProfessionalsRequested] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [learningConsent, setLearningConsent] = useState(false);
  const [learningConsentSaving, setLearningConsentSaving] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [pendingImage, setPendingImage] = useState<FisseImageAttachment | null>(null);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleImageSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!FISSE_IMAGE_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_FISSE_IMAGE_BYTES) {
      setError('Choose an image smaller than 4 MB.');
      return;
    }

    try {
      const dataUrl = await readImageAsDataUrl(file);
      setPendingImage({ dataUrl, name: file.name });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read this image.');
    }
  };

  const renderImagePicker = () => (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-brand-green hover:border-brand-green">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleImageSelected}
            disabled={loading}
          />
          <span aria-hidden="true">＋</span>
          Add photo
        </label>
        {pendingImage && (
          <div className="flex min-w-0 items-center gap-2 rounded-lg bg-brand-light-gray p-1.5">
            <Image
              src={pendingImage.dataUrl}
              alt="Selected photo preview"
              width={40}
              height={40}
              unoptimized
              className="h-10 w-10 rounded-md object-cover"
            />
            <span className="max-w-[150px] truncate text-xs text-brand-gray">{pendingImage.name}</span>
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              disabled={loading}
              className="rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </div>
  );

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open, step, showHistory]);

  useEffect(() => {
    if (compact && autoOpen) setOpen(true);
  }, [compact, autoOpen]);

  useEffect(() => {
    let active = true;
    if (!user || authLoading || !open) {
      if (!user) setConversations([]);
      return () => {
        active = false;
      };
    }

    apiFetch<ConversationSummary[]>('/fisse/conversations')
      .then((response) => {
        if (active) setConversations(response.data || []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load conversation history.');
      });

    return () => {
      active = false;
    };
  }, [user, authLoading, open]);

  const refreshConversations = async () => {
    if (!user) return;
    const response = await apiFetch<ConversationSummary[]>('/fisse/conversations');
    setConversations(response.data || []);
  };

  const saveStandaloneMessage = async (role: 'user' | 'assistant', content: string) => {
    setChatMessages((messages) => [...messages, { role, content }]);
    if (!conversationId || !user) return;
    try {
      await apiFetch(`/fisse/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ role, content }),
      });
      await refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this message to your history.');
    }
  };

  const updateLearningConsent = async (consent: boolean) => {
    if (!conversationId || !user) return;
    setLearningConsentSaving(true);
    setError('');
    try {
      const response = await apiFetch<{ consent: boolean }>(
        `/fisse/conversations/${conversationId}/learning-consent`,
        {
          method: 'PUT',
          body: JSON.stringify({ consent }),
        }
      );
      setLearningConsent(response.data?.consent === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Fisse learning consent.');
    } finally {
      setLearningConsentSaving(false);
    }
  };

  const startNewChat = () => {
    setStep('problem');
    setProblem('');
    setHasStartedChat(false);
    setSymptoms('');
    setLocation('');
    setResult(null);
    setProfessionalsRequested(false);
    setChatMessages([]);
    setConversationId(null);
    setLearningConsent(false);
    setChatInput('');
    setShowHistory(false);
    setPendingImage(null);
    setError('');
  };

  const submitProblem = async (value: string) => {
    const cleaned = value.trim();
    if (!cleaned) return;
    setHasStartedChat(true);
    if (isGreetingOnly(cleaned) && !pendingImage) {
      setProblem('');
      setStep('problem');
      setShowHistory(false);
      setError('');
      setChatMessages((messages) => [
        ...messages,
        { role: 'user', content: cleaned },
        { role: 'assistant', content: 'Hi! I’m Fisse. What problem can I help you with today?' },
      ]);
      return;
    }

    setProblem(cleaned);
    setStep('result');
    setShowHistory(false);
    setError('');
    setSymptoms('');
    setResult(null);
    setProfessionalsRequested(false);
    setChatMessages([{ role: 'user', content: cleaned, imageDataUrl: pendingImage?.dataUrl }]);
    setLoading(true);
    let activeConversationId: string | null = null;
    try {
      if (user && !authLoading) {
        try {
          const created = await apiFetch<{ _id: string }>('/fisse/conversations', {
            method: 'POST',
            body: JSON.stringify({ problem: cleaned }),
          });
          if (!created.data?._id) throw new Error('Fisse could not create a saved conversation.');
          activeConversationId = created.data._id;
          setConversationId(activeConversationId);
          await refreshConversations();
        } catch (err) {
          setConversationId(null);
          setError(err instanceof Error ? `${err.message} You can continue as a guest.` : 'Could not save this conversation. You can continue as a guest.');
        }
      } else {
        setConversationId(null);
      }

      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({
          problem: cleaned,
          conversationId: activeConversationId,
          history: [{ role: 'user', content: cleaned }],
          image: pendingImage?.dataUrl,
        }),
      });
      if (!response.data) throw new Error('Fisse could not prepare a response.');
      setPendingImage(null);
      setResult(response.data);
      setChatMessages((messages) => [...messages, { role: 'assistant', content: response.data!.message, data: response.data }]);
      if (user && activeConversationId) await refreshConversations();
    } catch (err) {
      setStep('problem');
      setError(err instanceof Error ? err.message : 'Fisse could not prepare a response.');
    } finally {
      setLoading(false);
    }
  };

  const submitProblemForm = (event: FormEvent) => {
    event.preventDefault();
    void submitProblem(problem);
  };

  const submitSymptoms = async (event: FormEvent) => {
    event.preventDefault();
    const userMessage = symptoms.trim() || (
      isSolarInstallationRequest(problem)
        ? 'I’m not sure which appliances I need to power yet.'
        : 'I’m not sure what the symptoms are yet.'
    );
    const imageDataUrl = pendingImage?.dataUrl;
    setLoading(true);
    setError('');
    setChatMessages((messages) => [...messages, { role: 'user', content: userMessage, imageDataUrl }]);
    try {
      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({ problem, symptoms, conversationId, userMessage, history: getFisseHistory(chatMessages), image: imageDataUrl }),
      });
      if (!response.data) throw new Error('Fisse could not prepare safe next steps.');
      setPendingImage(null);
      setResult(response.data);
      setProfessionalsRequested(false);
      setChatMessages((messages) => [...messages, { role: 'assistant', content: response.data!.message, data: response.data }]);
      setStep('result');
      if (user) await refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fisse could not prepare safe next steps.');
    } finally {
      setLoading(false);
    }
  };

  const sendFollowUp = async (event: FormEvent) => {
    event.preventDefault();
    const attachment = pendingImage;
    const answer = chatInput.trim() || (attachment ? 'Please inspect the attached photo.' : '');
    if (!answer) return;
    if (isProfessionalRequest(answer) && !attachment) {
      setChatInput('');
      await saveStandaloneMessage('user', answer);
      await requestProfessional();
      return;
    }

    const updatedSymptoms = [symptoms, answer].filter(Boolean).join(' ').slice(-500);
    setSymptoms(updatedSymptoms);
    setChatInput('');
    setLoading(true);
    setError('');
    setChatMessages((messages) => [...messages, { role: 'user', content: answer, imageDataUrl: attachment?.dataUrl }]);
    try {
      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({
          problem,
          symptoms: updatedSymptoms,
          conversationId,
          userMessage: answer,
          history: getFisseHistory(chatMessages),
          image: attachment?.dataUrl,
        }),
      });
      if (!response.data) throw new Error('Fisse could not update its guidance.');
      setPendingImage(null);
      setResult(response.data);
      setChatMessages((messages) => [...messages, { role: 'assistant', content: response.data!.message, data: response.data }]);
      if (user) await refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fisse could not update its guidance.');
    } finally {
      setLoading(false);
    }
  };

  const requestProfessional = async () => {
    setStep('location');
    setError('');
    const prompt = result?.emergency
      ? 'Where are you? I’ll look for a qualified professional. If anyone is in immediate danger, contact emergency services now.'
      : result?.intent === 'materials'
        ? 'Where should I look for verified merchants selling these materials?'
      : result?.intent === 'project'
        ? 'Where is the property? A renovation can involve several trades; tell me which parts you want changed so I can guide the search.'
      : result?.intent === 'installation'
        ? result.trade === 'solar-installer'
          ? 'Where is the property? I’ll look for nearby verified solar installers.'
          : 'Where is the property? I’ll look for a qualified professional for the installation.'
      : result?.intent === 'maintenance'
        ? 'Where is the property? I’ll look for a qualified professional for the maintenance work.'
      : 'If the checks did not fix it, where are you? I’ll look for nearby verified professionals.';
    await saveStandaloneMessage('assistant', prompt);
  };

  const getRecommendations = async (event: FormEvent) => {
    event.preventDefault();
    const professional = result?.intent === 'materials'
      ? 'verified merchants selling building materials'
      : result?.intent === 'project'
        ? 'a renovation professional'
      : result?.intent === 'installation'
        ? result.trade === 'solar-installer' ? 'a qualified solar installer' : 'a qualified installation professional'
      : result?.intent === 'maintenance'
        ? 'a qualified maintenance professional'
        : 'a professional';
    const userMessage = `Please find ${professional}${location.trim() ? ` near ${location.trim()}` : ''}.`;
    setLoading(true);
    setError('');
    setChatMessages((messages) => [...messages, { role: 'user', content: userMessage }]);
    try {
      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({ problem, symptoms, location, findProfessionals: true, conversationId, userMessage, history: getFisseHistory(chatMessages) }),
      });
      if (!response.data) throw new Error('Fisse could not prepare a recommendation.');
      setResult(response.data);
      setProfessionalsRequested(true);
      setChatMessages((messages) => [...messages, { role: 'assistant', content: response.data!.message, data: response.data }]);
      setStep('result');
      if (user) await refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fisse could not prepare a recommendation.');
    } finally {
      setLoading(false);
    }
  };

  const markResolved = async () => {
    setStep('resolved');
    await saveStandaloneMessage('user', 'Yes, it’s fixed.');
    await saveStandaloneMessage('assistant', 'Great, glad you got it sorted! If the problem returns, you can ask me to find a professional.');
  };

  const openConversation = async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<ConversationDetail>(`/fisse/conversations/${id}`);
      const conversation = response.data;
      if (!conversation) throw new Error('Could not open this conversation.');
      const loadedResult = isFisseResult(conversation.lastResult) ? conversation.lastResult : null;
      setPendingImage(null);
      setConversationId(conversation._id);
      setLearningConsent(conversation.learningConsent === true);
      setProblem(conversation.problem);
      setSymptoms(conversation.symptoms || '');
      setLocation(conversation.location || '');
      setResult(loadedResult);
      setProfessionalsRequested(Boolean(loadedResult?.professionalsRequested));
      setChatInput('');
      setChatMessages(conversation.messages.map((message) => ({
        role: message.role,
        content: message.content,
        data: isFisseResult(message.data) ? message.data : undefined,
      })));
      setStep(loadedResult ? 'result' : 'symptoms');
      setShowHistory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this conversation.');
    } finally {
      setLoading(false);
    }
  };

  const deleteConversation = async (id: string) => {
    try {
      await apiFetch(`/fisse/conversations/${id}`, { method: 'DELETE' });
      setConversations((items) => items.filter((item) => item._id !== id));
      if (conversationId === id) startNewChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this conversation.');
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 flex h-14 items-center gap-3 rounded-full bg-brand-green px-5 text-white shadow-2xl ring-4 ring-white/80 transition-transform hover:-translate-y-1"
        aria-label="Open Fisse AI assistant"
      >
        <Image src="/images/fisse-mascot.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover object-[50%_30%]" />
        <span className="font-bold">Ask Fisse</span>
      </button>
    );
  }

  const transcript = chatMessages.length > 0
    ? chatMessages
    : step === 'problem' && hasStartedChat
      ? [{ role: 'assistant' as const, content: 'Hi, I’m Fisse. What problem would you like help solving?' }]
      : [];

  return (
    <div className={`${compact ? 'fixed bottom-5 right-5 z-40 w-[calc(100%-2rem)] max-w-[390px] rounded-3xl shadow-2xl' : 'mx-auto w-full max-w-none'} overflow-hidden bg-white text-brand-black`}>
      {!dense && (
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-brand-green">
              <Image src="/images/fisse-mascot.png" alt="Fisse" width={44} height={44} className="h-11 w-11 rounded-full object-cover object-[50%_30%]" />
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
            </div>
            <div>
              <div className="font-bold">Fisse</div>
              <div className="text-xs text-brand-gray">AI problem assistant</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button type="button" onClick={() => setShowHistory((visible) => !visible)} className="rounded-full px-3 py-2 text-xs font-semibold text-brand-green hover:bg-brand-green/5">
                {showHistory ? 'Chat' : 'History'}
              </button>
            )}
            <button type="button" onClick={startNewChat} className="rounded-full px-3 py-2 text-xs font-semibold text-brand-gray hover:bg-gray-100">New chat</button>
            {compact && (
              <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 text-brand-gray hover:bg-gray-100" aria-label="Close Fisse">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`${dense ? 'max-h-[360px] px-0 py-0' : compact ? 'max-h-[520px] px-5 py-5' : 'max-h-[560px] px-5 py-5'} overflow-y-auto`}>
        {dense && (
          <div className="mb-2 flex items-center justify-end gap-2">
            {user && (
              <button type="button" onClick={() => setShowHistory((visible) => !visible)} className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-brand-green hover:bg-brand-green/5">
                {showHistory ? 'Chat' : 'History'}
              </button>
            )}
            {(step !== 'problem' || chatMessages.length > 0) && (
              <button type="button" onClick={startNewChat} className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-brand-gray hover:bg-gray-100">New chat</button>
            )}
          </div>
        )}

        {showHistory ? (
          <section aria-label="Fisse conversation history">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold">Your conversations</h2>
              <button type="button" onClick={startNewChat} className="text-xs font-semibold text-brand-green">New chat</button>
            </div>
            {conversations.length === 0 ? (
              <p className="rounded-xl bg-brand-light-gray px-3 py-4 text-sm text-brand-gray">Your saved Fisse conversations will appear here.</p>
            ) : (
              <ul className="space-y-2">
                {conversations.map((conversation) => (
                  <li key={conversation._id} className="flex items-center gap-2 rounded-xl border border-gray-100 p-3">
                    <button type="button" onClick={() => void openConversation(conversation._id)} className="min-w-0 flex-1 text-left" disabled={loading}>
                      <span className="block truncate text-sm font-semibold">{conversation.title}</span>
                      <span className="block truncate text-xs text-brand-gray">{conversation.lastMessage}</span>
                    </button>
                    <button type="button" onClick={() => void deleteConversation(conversation._id)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50" aria-label={`Delete ${conversation.title}`}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <>
            <div className={`${dense ? 'mb-2' : 'mb-4'} space-y-3`} role="log" aria-live="polite" aria-label="Conversation with Fisse">
              {transcript.map((message, index) => (
                <div key={`${index}-${message.role}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === 'user' ? 'rounded-tr-md bg-brand-green text-white' : 'rounded-tl-md bg-brand-light-gray text-brand-black'}`}>
                    {message.role === 'assistant' && (
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-brand-green">
                        <Image src="/images/fisse-mascot.png" alt="" width={20} height={20} className="h-5 w-5 rounded-full object-cover object-[50%_30%]" />
                        Fisse
                      </div>
                    )}
                    {message.imageDataUrl && (
                      <Image
                        src={message.imageDataUrl}
                        alt="Photo attached to this message"
                        width={240}
                        height={180}
                        unoptimized
                        className="mb-2 max-h-44 w-auto rounded-lg object-contain"
                      />
                    )}
                    <div className={message.role === 'assistant' ? '' : 'whitespace-pre-wrap'}>
                      {message.role === 'assistant'
                        ? renderCitedMessage(message.content, message.data?.sources || [])
                        : message.content}
                    </div>
                    {message.data?.clarifyingQuestion && (
                      <div className="mt-2 font-semibold">
                        {renderCitedMessage(message.data.clarifyingQuestion, message.data.sources || [])}
                      </div>
                    )}
                    {message.data?.solutions?.length ? (
                      <ul className="mt-2 space-y-1.5 border-t border-black/5 pt-2">
                        {message.data.solutions.map((solution) => <li key={solution} className="flex gap-2"><span className="text-brand-orange">•</span><span>{solution}</span></li>)}
                      </ul>
                    ) : null}
                    {message.data?.artisans?.length ? (
                      <ul className="mt-2 space-y-1 border-t border-black/5 pt-2">
                        {message.data.artisans.map((artisan) => <li key={artisan._id}>{artisan.businessName} — {artisan.location}</li>)}
                      </ul>
                    ) : null}
                    {message.data?.merchants?.length ? (
                      <ul className="mt-2 space-y-1 border-t border-black/5 pt-2">
                        {message.data.merchants.map((merchant) => <li key={merchant._id}>{merchant.businessName} — {merchant.location}</li>)}
                      </ul>
                    ) : null}
                    {message.data?.sources?.length ? (
                      <div className="mt-3 border-t border-black/5 pt-2">
                        <p className="mb-1 text-xs font-semibold text-brand-gray">Sources</p>
                        <ul className="space-y-1">
                          {message.data.sources.map((source, sourceIndex) => (
                            <li key={`${source.url}-${sourceIndex}`}>
                              <a href={source.url} target="_blank" rel="noreferrer" className="text-xs text-brand-green underline">
                                [{sourceIndex + 1}] {source.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-tl-md bg-brand-light-gray px-4 py-3 text-sm text-brand-gray">
                    Fisse is thinking through the safest next step...
                  </div>
                </div>
              )}
            </div>

            {step === 'problem' && dense && (
              <>
                <div className="mb-1">{renderImagePicker()}</div>
                <form onSubmit={submitProblemForm} className="flex items-center gap-2 rounded-full border border-gray-200 bg-white p-1.5 focus-within:border-brand-green">
                  <span className="pl-2 text-xl text-brand-green" aria-hidden="true">✦</span>
                  <input ref={inputRef} value={problem} onClick={() => setHasStartedChat(true)} onChange={(event) => { setProblem(event.target.value); setHasStartedChat(true); }} placeholder="Describe a repair or project..." className="min-w-0 flex-1 bg-transparent px-1 text-sm text-brand-black outline-none placeholder:text-gray-500" maxLength={500} />
                  <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green text-white disabled:opacity-50" aria-label="Ask Fisse" disabled={!problem.trim() || loading}>
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7 7 7-7 7" /></svg>
                  </button>
                </form>
                <div className="mt-2 sm:flex sm:items-center sm:gap-4">
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-500 sm:mb-0 sm:shrink-0 sm:text-xs">Try asking about</p>
                  <div className="flex flex-wrap gap-1.5 sm:flex-nowrap sm:gap-2">
                    {QUICK_PROBLEMS.map((item) => (
                      <button key={item} type="button" onClick={() => void submitProblem(item)} disabled={loading} className="min-h-8 whitespace-nowrap rounded-full border border-emerald-100 bg-white px-2.5 py-1 text-[10px] font-semibold text-brand-green transition hover:border-brand-green/40 hover:bg-emerald-50 disabled:opacity-50 sm:min-h-9 sm:px-3 sm:text-xs">
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {step === 'problem' && !dense && (
              <form onSubmit={submitProblemForm}>
                <div className="mb-3">{renderImagePicker()}</div>
                <div className="mb-3 flex flex-wrap gap-2">
                  {QUICK_PROBLEMS.map((item) => (
                    <button key={item} type="button" onClick={() => void submitProblem(item)} disabled={loading} className="rounded-full border border-brand-green/20 bg-white px-3 py-2 text-xs font-semibold text-brand-green hover:bg-brand-green/5 disabled:opacity-50">
                      {item}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 rounded-2xl border border-gray-200 p-2 focus-within:border-brand-green">
                  <input ref={inputRef} value={problem} onClick={() => setHasStartedChat(true)} onChange={(event) => { setProblem(event.target.value); setHasStartedChat(true); }} placeholder="Describe the problem..." className="min-w-0 flex-1 px-3 text-sm outline-none" maxLength={500} />
                  <button type="submit" className="rounded-xl bg-brand-green px-4 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={!problem.trim() || loading}>Send</button>
                </div>
              </form>
            )}

            {step === 'symptoms' && (
              <form onSubmit={submitSymptoms}>
                <div className="mb-3">{renderImagePicker()}</div>
                <div className="flex gap-2 rounded-2xl border border-gray-200 p-2 focus-within:border-brand-green">
                  <input
                    ref={inputRef}
                    value={symptoms}
                    onChange={(event) => setSymptoms(event.target.value)}
                    placeholder={isSolarInstallationRequest(problem)
                      ? 'For example: lights, fridge, water pump, number of rooms...'
                      : 'Examples: started yesterday, noisy, not turning on...'}
                    className="min-w-0 flex-1 px-3 text-sm outline-none"
                    maxLength={500}
                    disabled={loading}
                  />
                  <button type="submit" disabled={loading} className="rounded-xl bg-brand-green px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                    {loading ? 'Checking...' : isSolarInstallationRequest(problem) ? 'Share requirements' : 'Get safe steps'}
                  </button>
                </div>
                <button type="button" onClick={startNewChat} className="mt-3 text-xs font-semibold text-brand-gray hover:text-brand-green">Start a different topic</button>
              </form>
            )}

            {step === 'location' && (
              <form onSubmit={getRecommendations}>
                <label htmlFor="fisse-location" className="sr-only">Your location</label>
                <input ref={inputRef} id="fisse-location" list="fisse-locations" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Type your city or area" className="mb-3 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-brand-green" maxLength={100} required />
                <datalist id="fisse-locations">
                  {LOCATIONS.map((item) => <option key={item} value={item} />)}
                </datalist>
                <button type="submit" disabled={loading} className="w-full rounded-xl bg-brand-green px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {loading
                    ? result?.intent === 'materials' ? 'Finding merchants...' : 'Finding professionals...'
                    : result?.intent === 'materials' ? 'Find materials'
                      : result?.intent === 'installation' && result.trade === 'solar-installer' ? 'Find a solar installer'
                        : result?.intent === 'maintenance' ? 'Find a maintenance professional' : 'Find a professional'}
                </button>
              </form>
            )}

            {step === 'result' && result && (
              <div>
                {!professionalsRequested && !result.emergency && (
                  <form onSubmit={sendFollowUp} className="mb-4" aria-label="Continue the conversation with Fisse">
                    <div className="mb-2">{renderImagePicker()}</div>
                    <div className="flex gap-2">
                      <input
                        ref={inputRef}
                        value={chatInput}
                        onChange={(event) => setChatInput(event.target.value)}
                        placeholder={result.clarifyingQuestion ? 'Your answer...' : 'Ask a follow-up or share what happened...'}
                        className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-green"
                        maxLength={500}
                        disabled={loading}
                      />
                      <button type="submit" disabled={loading || (!chatInput.trim() && !pendingImage)} className="rounded-xl bg-brand-green px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
                        {loading ? 'Thinking...' : result.clarifyingQuestion ? 'Reply' : 'Ask Fisse'}
                      </button>
                    </div>
                  </form>
                )}

                {!professionalsRequested && (
                  <div className="mb-5 rounded-2xl border border-brand-green/15 bg-emerald-50 p-4">
                    {result.intent === 'project' ? (
                      <>
                        <p className="mb-2 text-sm font-bold">Let’s clarify the renovation scope before choosing materials or trades.</p>
                        <p className="text-sm text-brand-gray">Tell me which changes matter most, along with any budget or finish preferences.</p>
                      </>
                    ) : result.intent === 'materials' ? (
                      <>
                        <p className="mb-3 text-sm font-bold">Would you like help finding these materials?</p>
                        <button type="button" onClick={() => void requestProfessional()} className="w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                          Find building materials
                        </button>
                      </>
                    ) : result.intent === 'installation' ? (
                      <>
                        <p className="mb-3 text-sm font-bold">
                          {result.trade === 'solar-installer'
                            ? 'Connect with a qualified solar installer to plan your system.'
                            : 'Would you like help finding a qualified professional for this installation?'}
                        </p>
                        <button type="button" onClick={() => void requestProfessional()} className="w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                          {result.trade === 'solar-installer' ? 'Find a solar installer' : 'Find an installation professional'}
                        </button>
                      </>
                    ) : result.intent === 'maintenance' ? (
                      <>
                        <p className="mb-3 text-sm font-bold">Would you like help finding a professional for this maintenance work?</p>
                        <button type="button" onClick={() => void requestProfessional()} className="w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                          Find a maintenance professional
                        </button>
                      </>
                    ) : result.intent === 'question' || result.intent === 'clarify' ? (
                      <p className="text-sm text-brand-gray">You can continue with a follow-up question or add more details in the chat.</p>
                    ) : result.diyPossible && !result.emergency && !result.clarifyingQuestion ? (
                      <>
                        <p className="mb-3 text-sm font-bold">Did that fix the problem?</p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <button type="button" onClick={() => void markResolved()} className="flex-1 rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">Yes, it’s fixed</button>
                          <button type="button" onClick={() => void requestProfessional()} className="flex-1 rounded-xl border border-brand-green px-3 py-2.5 text-sm font-bold text-brand-green">No, find a professional</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="mb-3 text-sm font-bold">
                          This may need a skilled professional.
                        </p>
                        <button type="button" onClick={() => void requestProfessional()} className="w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                          Find a professional
                        </button>
                      </>
                    )}
                  </div>
                )}

                {user && conversationId && !result.emergency && (
                  <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
                    <label className="flex items-start gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={learningConsent}
                        onChange={(event) => void updateLearningConsent(event.target.checked)}
                        disabled={learningConsentSaving}
                        className="mt-1 accent-brand-green"
                      />
                      <span>Allow this conversation to help improve Fisse</span>
                    </label>
                    <p className="mt-2 text-xs leading-5 text-brand-gray">
                      Optional: common contact details and address patterns are removed from excerpts before an authorized reviewer sees them. Fisse only uses guidance after a reviewer approves it. Turn this off anytime to remove this conversation’s contribution.
                    </p>
                    {learningConsent && (
                      <p className="mt-2 text-xs font-semibold text-brand-green">
                        This conversation is opted in for review.
                      </p>
                    )}
                  </div>
                )}

                {result.artisans.length > 0 && (
                  <div className="mb-4">
                    <h3 className="mb-2 text-sm font-bold">{result.intent === 'installation' && result.trade === 'solar-installer' ? 'Recommended solar installers' : 'Recommended professionals'}</h3>
                    <div className="space-y-2">
                      {result.artisans.map((artisan) => (
                        <button key={artisan._id} type="button" onClick={() => router.push(`/artisan/${artisan.slug}`)} className="flex w-full items-center justify-between rounded-xl border border-gray-200 px-3 py-3 text-left hover:border-brand-green">
                          <div>
                            <div className="text-sm font-bold">{artisan.businessName}</div>
                            <div className="text-xs text-brand-gray">{artisan.location}</div>
                          </div>
                          <div className="text-xs font-bold text-brand-orange">★ {artisan.averageRating?.toFixed(1) || 'New'}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.merchants.length > 0 && (
                  <div className="mb-4">
                    <h3 className="mb-2 text-sm font-bold">Trusted merchants for materials</h3>
                    <div className="space-y-2">
                      {result.merchants.map((merchant) => (
                        <button key={merchant._id} type="button" onClick={() => router.push(`/merchant/${merchant.slug}`)} className="flex w-full items-center justify-between rounded-xl border border-gray-200 px-3 py-3 text-left hover:border-brand-orange">
                          <div>
                            <div className="text-sm font-bold">{merchant.businessName}</div>
                            <div className="text-xs text-brand-gray">{merchant.location}</div>
                          </div>
                          <div className="text-xs font-bold text-brand-orange">★ {merchant.averageRating?.toFixed(1) || 'New'}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {professionalsRequested && result.artisans.length === 0 && result.merchants.length === 0 && (
                  <button
                    type="button"
                    onClick={() => router.push(
                      result.intent === 'materials'
                        ? '/shop'
                        : result.trade
                          ? `/search?trade=${encodeURIComponent(result.trade)}${location ? `&location=${encodeURIComponent(location)}` : ''}`
                          : '/search'
                    )}
                    className="mb-4 w-full rounded-xl border border-brand-green px-4 py-3 text-sm font-bold text-brand-green"
                  >
                    {result.intent === 'materials' ? 'Browse building materials' : 'Search all matching options'}
                  </button>
                )}

                <button type="button" onClick={startNewChat} className="w-full text-center text-xs font-bold text-brand-gray hover:text-brand-green">Start a new topic</button>
              </div>
            )}

            {step === 'resolved' && (
              <div className="rounded-2xl bg-emerald-50 px-4 py-5 text-center">
                <div className="mb-2 text-2xl text-brand-green" aria-hidden="true">✓</div>
                <h3 className="mb-2 font-bold">Glad you got it sorted!</h3>
                <p className="mb-4 text-sm text-brand-gray">If the problem returns or you want a professional, Fisse can help you find one.</p>
                <button type="button" onClick={startNewChat} className="rounded-xl bg-brand-green px-4 py-2.5 text-sm font-bold text-white">Start a new topic</button>
              </div>
            )}

            {!user && !authLoading && (
              <p className="mt-3 text-center text-xs text-brand-gray">
                <Link href="/login" className="font-semibold text-brand-green hover:underline">Sign in</Link> to save this conversation.
              </p>
            )}
          </>
        )}

        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      </div>
    </div>
  );
}
