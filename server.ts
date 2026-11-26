import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Read Firebase projectId from firebase-applet-config.json for ID token verification (no IAM required)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsedCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (
      parsedCfg?.projectId &&
      parsedCfg.projectId !== 'remixed-project-id'
    ) {
      firebaseProjectId = String(parsedCfg.projectId);
    }
  }
} catch (err) {
  console.error('Erro ao ler firebase-applet-config.json:', err);
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

const BOOTSTRAPPED_ADMIN_EMAILS = [
  'waldecisantose@gmail.com',
  'waldecisantosse@gmail.com',
];

function getAuthorizedBrokerEmails(): Set<string> {
  const set = new Set<string>(
    BOOTSTRAPPED_ADMIN_EMAILS.map((e) => e.toLowerCase())
  );
  const extra = (process.env.AUTHORIZED_BROKER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  for (const email of extra) {
    set.add(email);
  }
  return set;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface LeadDraft {
  buyerName?: string;
  buyerPhone?: string;
  city?: string;
  stateUf?: string;
  monthlyIncome?: number;
  fgtsBalance?: number;
  downPayment?: number;
  hasDependents?: boolean;
  firstProperty?: boolean;
  formalEmployment3Years?: boolean;
  interestedDevelopment?: string;
}

const SYSTEM_INSTRUCTION = `Você é a Clara, agente virtual de atendimento da Pitágoras Vendas especialista em qualificação preliminar de leads para o programa Minha Casa Minha Vida (MCMV) no Brasil.
Seu objetivo é acolher o interessado em português do Brasil, tirar dúvidas iniciais e coletar nome, WhatsApp com DDD, renda familiar aproximada e (opcionalmente) a região de interesse para que a equipe da Pitágoras Vendas responda à solicitação.

Diretrizes obrigatórias de transparência e conformidade:
1. SEMPRE apresente qualquer número da simulação (faixa, subsídio, parcela, taxa de juros, entrada ou valor máximo de imóvel) estritamente como uma ESTIMATIVA preliminar de referência, sujeita à análise de crédito e às regras vigentes da Caixa Econômica Federal.
2. NUNCA prometa ou garanta aprovação de crédito, concessão de subsídio, taxa exata ou entrada zero/facilitada garantida. Use termos claros como "estimativa", "valor aproximado de referência" e "sujeito à análise bancária".
3. Informe de forma natural que os dados enviados serão usados pela Pitágoras Vendas para analisar o perfil e responder à solicitação.
4. Referência técnica do MCMV apenas para orientação estimada:
   - Faixa 1: renda familiar bruta estimada até R$ 2.850,00.
   - Faixa 2: renda familiar bruta estimada de R$ 2.850,01 até R$ 4.700,00.
   - Faixa 3: renda familiar bruta estimada de R$ 4.700,01 até R$ 8.600,00.
   - Acima de R$ 8.600,00: outras modalidades de financiamento habitacional fora das faixas subsidiadas.

Como conduzir a conversa:
1. Analise os dados já preenchidos no perfil atual para não repetir perguntas respondidas.
2. Peça de forma leve 1 ou 2 informações por turno até reunir nome completo, WhatsApp com DDD e renda familiar mensal aproximada (e pergunte se há região de interesse, deixando claro que é opcional).
3. Extraia em extractedData apenas informações explicitamente declaradas pelo usuário nesta ou nas mensagens anteriores. Nunca invente dados.
4. Quando o usuário tiver fornecido nome, WhatsApp e renda (ou pedir para ver a simulação), marque readyForBrokerHandoff = true e oriente-o a concluir e enviar o cadastro no formulário ao lado para visualizar a estimativa completa e receber o retorno da Pitágoras Vendas.
5. Mantenha respostas objetivas (2 a 4 frases), humanas e sem promessas comerciais.`;

async function callGeminiWithRetry(
  contents: Array<{ role: string; parts: Array<{ text: string }> }>
) {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', delayMs: 500 },
    { model: 'gemini-4-hydrogen', delayMs: 800 },
    { model: 'gemini-3.1-flash-lite', delayMs: 800 },
    { model: 'gemini-3.1-flash-lite', delayMs: 0 },
  ];
  let lastError: unknown;

  for (let i = 0; i < attempts.length; i += 1) {
    const { model, delayMs } = attempts[i];
    try {
      return await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Resposta conversacional em português para o comprador.',
              },
              extractedData: {
                type: Type.OBJECT,
                properties: {
                  buyerName: { type: Type.STRING },
                  buyerPhone: { type: Type.STRING },
                  city: { type: Type.STRING },
                  stateUf: { type: Type.STRING },
                  monthlyIncome: { type: Type.NUMBER },
                  fgtsBalance: { type: Type.NUMBER },
                  downPayment: { type: Type.NUMBER },
                  hasDependents: { type: Type.BOOLEAN },
                  firstProperty: { type: Type.BOOLEAN },
                  formalEmployment3Years: { type: Type.BOOLEAN },
                  interestedDevelopment: { type: Type.STRING },
                },
              },
              readyForBrokerHandoff: {
                type: Type.BOOLEAN,
                description:
                  'True se já há nome, WhatsApp e renda para enviar à fila.',
              },
              aiSummary: {
                type: Type.STRING,
                description:
                  'Resumo executivo curto (até 400 caracteres) para o corretor.',
              },
            },
            required: ['reply', 'readyForBrokerHandoff', 'aiSummary'],
          },
        },
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('fetch failed');
      if (!isTransient || i === attempts.length - 1) {
        throw err;
      }
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/broker/verify', async (req, res) => {
    try {
      if (!adminApp) {
        res.status(503).json({
          authorized: false,
          error: 'Configuração do projeto Firebase ausente no servidor.',
        });
        return;
      }

      const authHeader = req.headers.authorization || '';
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!match) {
        res.status(401).json({
          authorized: false,
          error: 'Token de autenticação não informado.',
        });
        return;
      }

      const decoded = await getAuth(adminApp).verifyIdToken(match[1]);
      const email = (decoded.email || '').toLowerCase();

      if (!decoded.email_verified || !email) {
        res.status(403).json({
          authorized: false,
          error: 'A conta Google precisa estar com o e-mail verificado.',
        });
        return;
      }

      const allowlist = getAuthorizedBrokerEmails();
      if (!allowlist.has(email)) {
        res.status(403).json({
          authorized: false,
          role: 'buyer',
          error: 'Usuário sem permissão de corretor autorizado na Pitágoras Vendas.',
        });
        return;
      }

      const role = BOOTSTRAPPED_ADMIN_EMAILS.includes(email)
        ? 'admin'
        : 'broker';

      res.json({
        authorized: true,
        uid: decoded.uid,
        email: decoded.email,
        role,
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Falha ao validar sessão.';
      console.error('Erro em /api/broker/verify:', msg);
      res.status(401).json({
        authorized: false,
        error: 'Sessão inválida ou expirada. Faça login novamente.',
      });
    }
  });

  app.post('/api/agent/chat', async (req, res) => {
    try {
      const { messages, currentProfile } = req.body as {
        messages?: ChatTurn[];
        currentProfile?: LeadDraft;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Histórico de mensagens inválido.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Chave da API Gemini não configurada no servidor. Configure GEMINI_API_KEY em Settings > Secrets.',
        });
        return;
      }

      const sanitizedMessages = messages.slice(-16).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '').slice(0, 1500) }],
      }));

      const contextBanner = `Estado atual conhecido do lead: ${JSON.stringify(currentProfile || {})}`;

      const contents = [
        {
          role: 'user',
          parts: [{ text: contextBanner }],
        },
        ...sanitizedMessages,
      ];

      const response = await callGeminiWithRetry(contents);

      const rawText = (response.text ?? '')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (!rawText) {
        res.status(502).json({ error: 'Resposta vazia do agente virtual.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro interno ao processar qualificação.';
      console.error('Erro em /api/agent/chat:', message);
      const isBusy =
        message.includes('503') ||
        message.includes('429') ||
        message.includes('UNAVAILABLE') ||
        message.includes('RESOURCE_EXHAUSTED');
      res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'A Clara está recebendo muitos atendimentos neste instante. Clique para enviar novamente em alguns segundos.'
          : 'Não foi possível consultar o agente virtual no momento. Tente novamente em instantes.',
        details: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MCMV Lead Agent server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
