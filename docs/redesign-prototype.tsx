import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Sparkles,
  AtSign,
  ArrowUpRight,
  CornerDownLeft,
  Globe,
  Search,
  Columns2,
  X,
  ArrowLeft,
  Zap,
  Scale,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Sun,
  Moon,
  Settings,
  Command,
  Layers,
  FileCode2,
  Clipboard,
  History,
  ChevronUp,
  Bookmark,
  Braces,
  StickyNote,
  Download,
  Plus,
  RefreshCw,
  Trash2,
  Keyboard,
  Shield,
  Sliders,
  Cpu,
  LayoutGrid,
  Database,
  Check,
  ExternalLink,
} from 'lucide-react';

// ============================================================================
// 1. DATA & CONSTANTS
// ============================================================================

const CONTEXT_ITEMS = [
  {
    id: 'tab-pr',
    type: 'tab',
    shortTitle: 'PR #4821 · arrow-rs',
    title: 'apache/arrow-rs#4821: Zero-copy Parquet buffer pooling',
    url: 'github.com/apache/arrow-rs/pull/4821',
    pinyin: 'pr arrow parquet zero copy',
    tokens: '3.2k',
    snippet: 'pub struct BufferPool { arenas: Vec<AlignedBuf>, max_bytes: usize } // 优化解码路径内存复用',
  },
  {
    id: 'tab-rfc',
    type: 'tab',
    shortTitle: 'WXT Manifest V3 指南',
    title: 'WXT 架构文档：Chrome MV3 Service Worker 保活与脚本注入',
    url: 'wxt.dev/guide/essentials/scripting',
    pinyin: 'wxt manifest v3 zhinan chrome sw',
    tokens: '1.8k',
    snippet: 'chrome.scripting.executeScript({ target: { tabId }, func: extractMainContent })',
  },
  {
    id: 'tab-paper',
    type: 'tab',
    shortTitle: 'Attention Sink 论文',
    title: 'Efficient Streaming Language Models with Attention Sinks (arXiv)',
    url: 'arxiv.org/abs/2309.17453',
    pinyin: 'attention sink lunwen arxiv streaming',
    tokens: '5.4k',
    snippet: 'Keeping initial sink tokens stabilizes KV-cache eviction over infinite sequence lengths.',
  },
  {
    id: 'group-rust',
    type: 'group',
    shortTitle: '标签组 · Rust 性能优化 (4页)',
    title: '当前标签组：Rust 性能优化调研（含 4 个已打开标签页）',
    url: '4 tabs · github.com, docs.rs, reddit.com',
    pinyin: 'biaoqianzu rust xingneng youhua 4',
    tokens: '9.6k',
    snippet: '汇总 4 个页面：Tokio 调度延迟分析、jemalloc 对比、SIMD 向量化与 Flamegraph 采样。',
  },
  {
    id: 'clip-latest',
    type: 'clipboard',
    shortTitle: '剪贴板 · Cargo.toml 片段',
    title: '剪贴板最新文本（2 分钟前复制）',
    url: 'Clipboard · 184 chars',
    pinyin: 'jiantieban clipboard cargo toml',
    tokens: '0.2k',
    snippet: '[dependencies] arrow-array = "53.2", arrow-select = "53.2", tokio = { version = "1.40", features = ["full"] }',
  },
];

const SINGLE_MODELS = [
  { id: 'claude', name: 'Claude 3.7', badge: '架构与代码', color: '#D97757' },
  { id: 'deepseek', name: 'DeepSeek R1', badge: '深度推理', color: '#4E7BFF' },
  { id: 'chatgpt', name: 'ChatGPT o3', badge: '全能主力', color: '#10A37F' },
  { id: 'kimi', name: 'Kimi k1.5', badge: '长文检索', color: '#10B981' },
  { id: 'doubao', name: '豆包 Pro', badge: '中文语境', color: '#38BDF8' },
];

const MODEL_ENSEMBLES = [
  {
    id: 'code',
    name: '代码深度组',
    models: [SINGLE_MODELS[0], SINGLE_MODELS[1]],
  },
  {
    id: 'research',
    name: '中文检索组',
    models: [SINGLE_MODELS[3], SINGLE_MODELS[4]],
  },
  {
    id: 'general',
    name: '综合推理组',
    models: [SINGLE_MODELS[2], SINGLE_MODELS[0]],
  },
];

const ALL_PLATFORMS = [
  { id: 'claude', name: 'Claude', url: 'claude.ai', color: '#D97757', enabled: true, status: 'online' },
  { id: 'deepseek', name: 'DeepSeek', url: 'chat.deepseek.com', color: '#4E7BFF', enabled: true, status: 'online' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'chatgpt.com', color: '#10A37F', enabled: true, status: 'online' },
  { id: 'kimi', name: 'Kimi', url: 'kimi.moonshot.cn', color: '#10B981', enabled: true, status: 'online' },
  { id: 'doubao', name: '豆包', url: 'doubao.com', color: '#38BDF8', enabled: true, status: 'online' },
  { id: 'tongyi', name: '通义千问', url: 'tongyi.aliyun.com', color: '#6366F1', enabled: false, status: 'idle' },
  { id: 'yuanbao', name: '腾讯元宝', url: 'yuanbao.tencent.com', color: '#14B8A6', enabled: false, status: 'idle' },
];

const SEARCH_ENGINES = [
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=' },
  { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=' },
  { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  { id: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd=' },
];

const INITIAL_PINNED_SITES = [
  { id: 'gh', name: 'GitHub', url: 'https://github.com', keywords: ['gh', 'github', '代码'], mono: 'GH' },
  { id: 'v2', name: 'V2EX', url: 'https://v2ex.com', keywords: ['v2', 'v2ex', '社区'], mono: 'V2' },
  { id: 'bili', name: 'Bilibili', url: 'https://bilibili.com', keywords: ['bili', 'bzhan', 'b站'], mono: 'BL' },
  { id: 'zh', name: '知乎', url: 'https://zhihu.com', keywords: ['zh', 'zhihu', '知乎'], mono: 'ZH' },
  { id: 'hf', name: 'HuggingFace', url: 'https://huggingface.co', keywords: ['hf', 'hugging', '模型'], mono: 'HF' },
  { id: 'mdn', name: 'MDN Docs', url: 'https://developer.mozilla.org', keywords: ['mdn', 'docs', '文档'], mono: 'MD' },
];

const BOOKMARKS = [
  { title: 'WXT Framework Docs', url: 'wxt.dev', folder: '工程' },
  { title: 'Apache Arrow Rust Crate', url: 'docs.rs/arrow', folder: '工程' },
  { title: 'Tailwind CSS v4 Reference', url: 'tailwindcss.com', folder: '设计' },
  { title: 'Linear Method Principles', url: 'linear.app/method', folder: '产品' },
  { title: 'Anthropic Prompt Library', url: 'docs.anthropic.com', folder: 'AI' },
  { title: 'arXiv CS.CL Daily', url: 'arxiv.org/list/cs.CL', folder: 'AI' },
];

const RECENT_SESSIONS = [
  {
    id: 's1',
    title: 'Parquet 零拷贝 BufferPool 内存泄漏排查',
    model: 'Claude 3.7',
    time: '12 分钟前',
    context: CONTEXT_ITEMS[0],
  },
  {
    id: 's2',
    title: 'Chrome MV3 后台保活与脚本按需注入方案',
    model: 'DeepSeek R1',
    time: '1 小时前',
    context: CONTEXT_ITEMS[1],
  },
];

const DEFAULT_SETTINGS = {
  asciiWaveEnabled: true,
  asciiIntensity: 0.72,
  focusDimEnabled: true,
  clock24h: true,
  zenShowSeconds: true,
  searchEngine: 'google',
  judgeModel: 'Claude 3.7',
  judgePrompt: '对比双方回答，精准指出核心共识、关键分歧与潜在幻觉，给出可直接落地的终审建议。',
  autoAttachCurrentPage: true,
  maxExtractChars: 12000,
  stripNoiseDom: true,
  excludedDomains: 'mail.google.com, bank.*, localhost:3000',
  showAmbientDock: true,
};

// ============================================================================
// 2. MOCK AI STREAMING & CROSS-REVIEW GENERATORS
// ============================================================================

function generateModelAnswer(modelId, query, contexts) {
  const ctxSummary = contexts.length
    ? `已读取 ${contexts.map((c) => `「${c.shortTitle}」`).join('、')} 的提取正文。\n\n`
    : '';

  if (modelId === 'claude') {
    return `${ctxSummary}### 核心结论与架构审视\n针对「${query}」，最关键的改动在于将原有按页分配的临时缓冲区改为可复用的 \`BufferPool\`。\n\n1. **收益明确**：在宽表高频解码场景下，可降低约 35%~45% 的短生命周期堆分配与 allocator 锁竞争。\n2. **潜在风险**：当单个 Parquet RowGroup 异常庞大时，池内最大槽位若缺乏高水位淘汰（LRU / Cap），会导致常驻 RSS 无法回落。\n\n\`\`\`rust\nif self.total_bytes + buf.capacity() <= self.max_bytes {\n    self.arenas.push(buf);\n}\n\`\`\`\n建议在归还路径显式增加上限守卫，避免长尾大块内存长期驻留。`;
  }

  if (modelId === 'deepseek') {
    return `${ctxSummary}### 深度推演与边界核查\n结合上下文与你的问题「${query}」，我从内存安全与并发两条线做了核查：\n\n- **并发争用点**：如果多个 Tokio worker 共享同一个 \`Mutex<BufferPool>\`，高并发下锁等待可能抵消零拷贝收益，建议改为 \`thread_local!\` 或分段分片池。\n- **生命周期陷阱**：切分后的 \`Buffer::slice\` 若仍持有父 \`AlignedBuf\` 的引用计数，必须确保归还前 \`Arc::strong_count == 1\`，否则会触发静默克隆或逻辑泄漏。\n- **验证建议**：用 \`dhat-rs\` 跑一轮 1GB 混合压缩列的峰谷内存曲线，对比回落后的常驻内存。`;
  }

  if (modelId === 'kimi') {
    return `${ctxSummary}### 结构化梳理与中文要点\n围绕「${query}」，我帮你把上下文里的核心信息浓缩为三点：\n\n1. **背景动因**：传统逐行解码会产生大量碎片化内存申请，新方案通过复用对齐缓冲区显著提速。\n2. **落地前置条件**：需要同步调整上层读取器的最大内存预算配置，防止极端大文件把池子撑爆。\n3. **下一步行动**：先在只读查询链路灰度开启，重点观察 P99 延迟与进程常驻内存（RSS）的变化。`;
  }

  return `${ctxSummary}### 综合解答\n针对「${query}」，结合你挂载的上下文，建议按以下三步推进：\n\n1. **先锁定最小可复现基准**：用真实数据分布做对比压测，确认收益来源。\n2. **补齐边界守卫**：为缓冲区设置明确的内存上限和超时回收策略，防止 OOM。\n3. **渐进灰度**：保留特性开关（Feature Flag），确保线上可秒级回退。`;
}

function generateCrossReview(models, query, contexts) {
  const [m1, m2] = models;
  const ctxLabel = contexts.length ? `（基于 ${contexts.map((c) => c.shortTitle).join(' + ')}）` : '';
  return {
    consensus: `${m1.name} 与 ${m2.name} 均确认该方案在高频解码下能显著降低堆分配开销，且都指出了「缺乏高水位回收导致 RSS 驻留」的核心隐患${ctxLabel}。`,
    divergence: `${m1.name} 侧重单池容量上限守卫；${m2.name} 进一步指出了多线程共享 Mutex 的锁争用以及 Arc 引用计数未归零的隐蔽边界。`,
    verdict: `**推荐终审方案**：合并两者优点——归还路径加上 \`max_bytes\` 硬上限，同时采用 **Thread-Local / 分片池** 规避跨线程锁竞争，并用 \`dhat-rs\` 补齐峰值回落测试。`,
  };
}

function renderFormattedText(text) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('```')) {
      const cleaned = part.replace(/^```[a-z]*\n?/, '').replace(/```$/, '');
      return (
        <pre
          key={idx}
          className="my-2.5 p-3 rounded-xl bg-black/35 border border-white/10 font-mono text-[12px] leading-relaxed overflow-x-auto text-emerald-200/95"
        >
          <code>{cleaned}</code>
        </pre>
      );
    }
    return (
      <div key={idx} className="space-y-1.5 leading-relaxed">
        {part.split('\n').map((line, lineIdx) => {
          if (!line.trim()) return <div key={lineIdx} className="h-1" />;
          if (line.startsWith('### ')) {
            return (
              <h4 key={lineIdx} className="text-[13px] font-semibold tracking-tight pt-1 opacity-95">
                {line.replace('### ', '')}
              </h4>
            );
          }
          const tokens = line.split(/(\*\*.*?\*\*|`.*?`)/g);
          return (
            <p key={lineIdx} className="opacity-85">
              {tokens.map((tok, tIdx) => {
                if (tok.startsWith('**') && tok.endsWith('**')) {
                  return (
                    <strong key={tIdx} className="font-semibold opacity-100">
                      {tok.slice(2, -2)}
                    </strong>
                  );
                }
                if (tok.startsWith('`') && tok.endsWith('`')) {
                  return (
                    <code
                      key={tIdx}
                      className="px-1.5 py-0.5 rounded bg-current/10 font-mono text-[11.5px]"
                    >
                      {tok.slice(1, -1)}
                    </code>
                  );
                }
                return tok;
              })}
            </p>
          );
        })}
      </div>
    );
  });
}

// ============================================================================
// 3. LIVING ASCII WAVE CANVAS (Low-Noise Atmospheric Backdrop)
// ============================================================================

function AsciiWaveCanvas({ theme, enabled, intensity, dimmed }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let width = 0;
    let height = 0;
    const mouse = { x: -999, y: -999 };
    const chars = ' .,:;~=+*';

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);

    let t = 0;
    const render = () => {
      t += 0.012;
      ctx.clearRect(0, 0, width, height);

      const cellW = 24;
      const cellH = 26;
      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      const isDark = theme === 'obsidian';
      const baseAlpha = (dimmed ? 0.06 : 0.16) * intensity;

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW / 2;
          const y = r * cellH + cellH / 2;

          const wave =
            Math.sin(c * 0.18 + t) * 0.5 +
            Math.cos(r * 0.22 - t * 0.75) * 0.5 +
            Math.sin((c + r) * 0.1 + t * 0.45) * 0.35;

          const dx = x - mouse.x;
          const dy = y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const ripple = dist < 180 ? (1 - dist / 180) * 1.1 : 0;

          const norm = Math.max(0, Math.min(1, (wave + 1.35) / 2.7 + ripple * 0.45));
          const charIdx = Math.floor(norm * (chars.length - 1));
          const ch = chars[charIdx];
          if (ch === ' ') continue;

          const alpha = Math.min(0.45, baseAlpha * (0.4 + norm * 0.9 + ripple));
          ctx.fillStyle = isDark
            ? `rgba(218, 224, 236, ${alpha.toFixed(3)})`
            : `rgba(32, 35, 42, ${alpha.toFixed(3)})`;
          ctx.fillText(ch, x, y);
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [theme, enabled, intensity, dimmed]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0 transition-opacity duration-700"
      style={{ opacity: dimmed ? 0.45 : 1 }}
    />
  );
}

// ============================================================================
// 4. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Theme & Global UI States
  const [theme, setTheme] = useState('obsidian'); // 'obsidian' | 'alabaster'
  const [viewMode, setViewMode] = useState('idle'); // 'idle' | 'chat'
  const [zenMode, setZenMode] = useState(false); // Click Clock -> Zen Focus Mode
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdKOpen, setCmdKOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('appearance');
  const [toast, setToast] = useState(null);

  // Settings & Workspace Data
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [platforms, setPlatforms] = useState(ALL_PLATFORMS);
  const [pinnedSites, setPinnedSites] = useState(INITIAL_PINNED_SITES);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteUrl, setNewSiteUrl] = useState('');

  // Clock State
  const [now, setNow] = useState(() => new Date());

  // Omni-Box State (80% Search & Single Model; 15% On-Demand Compare)
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [selectedContexts, setSelectedContexts] = useState([]);
  const [singleModelIdx, setSingleModelIdx] = useState(0);
  const [compareMode, setCompareMode] = useState(false);
  const [ensembleIdx, setEnsembleIdx] = useState(0);

  // @ Autocomplete Menu State
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  // Chat Stage & Streaming State (1 model by default -> expands to 2 on demand)
  const [activeQuery, setActiveQuery] = useState('');
  const [activeContexts, setActiveContexts] = useState([]);
  const [activeModels, setActiveModels] = useState([SINGLE_MODELS[0]]);
  const [streamTexts, setStreamTexts] = useState(['']);
  const [isStreaming, setIsStreaming] = useState(false);
  const [reviewState, setReviewState] = useState('idle'); // 'idle' | 'loading' | 'done'
  const [reviewData, setReviewData] = useState(null);

  // Drawer Tools State
  const [drawerTab, setDrawerTab] = useState('sites'); // 'sites' | 'bookmarks' | 'tools'
  const [jsonToolText, setJsonToolText] = useState('{"project":"Baseplate","mode":"single-first","context":["@PR"]}');
  const [scratchpad, setScratchpad] = useState('• 确认 Parquet BufferPool 的 max_bytes 边界\n• 验收 Chrome MV3 全局 Cmd+K 浮层');

  // Cmd+K Overlay State
  const [cmdKInput, setCmdKInput] = useState('');
  const [cmdKContexts, setCmdKContexts] = useState([CONTEXT_ITEMS[0]]);

  // Refs
  const inputRef = useRef(null);
  const cmdKInputRef = useRef(null);
  const streamTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const isDark = theme === 'obsidian';
  const currentSingleModel = SINGLE_MODELS[singleModelIdx];
  const currentEnsemble = MODEL_ENSEMBLES[ensembleIdx];
  const currentSearchEngine = useMemo(
    () => SEARCH_ENGINES.find((e) => e.id === settings.searchEngine) || SEARCH_ENGINES[0],
    [settings.searchEngine]
  );
  const isZenActive = zenMode && viewMode === 'idle';

  // Live Clock Tick
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Toast Helper
  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Update Setting Helper
  const updateSetting = (key, val) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  // Filtered @ Mention Items
  const filteredContexts = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    const unselected = CONTEXT_ITEMS.filter(
      (item) => !selectedContexts.some((s) => s.id === item.id)
    );
    if (!q) return unselected;
    return unselected.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.shortTitle.toLowerCase().includes(q) ||
        item.pinyin.toLowerCase().includes(q)
    );
  }, [mentionQuery, selectedContexts]);

  // Intent Routing Detection (80% Search / Single AI / Direct)
  const intent = useMemo(() => {
    const trimmed = inputValue.trim();
    const lower = trimmed.toLowerCase();
    if (!trimmed) {
      return { mode: 'ai', matchSite: null };
    }
    if (selectedContexts.length > 0 || compareMode) {
      return { mode: 'ai', matchSite: null };
    }
    const isUrl =
      /^https?:\/\//.test(lower) ||
      /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/.test(lower);
    if (isUrl) {
      return {
        mode: 'direct',
        matchSite: {
          name: lower.replace(/^https?:\/\//, ''),
          url: lower.startsWith('http') ? lower : `https://${lower}`,
        },
      };
    }
    const matched = pinnedSites.find(
      (s) =>
        s.name.toLowerCase().startsWith(lower) ||
        s.keywords.some((k) => k === lower || (lower.length >= 2 && k.startsWith(lower)))
    );
    if (matched) {
      return { mode: 'direct', matchSite: matched };
    }
    const looksLikeQuestion =
      /[?？]/.test(trimmed) ||
      /^(如何|怎么|为什么|帮我|总结|解释|对比|翻译|写一个|写一段|分析|找出|请|what|how|why|explain|write|fix)/i.test(
        trimmed
      ) ||
      trimmed.length > 18;
    if (!looksLikeQuestion) {
      return { mode: 'search', matchSite: null };
    }
    return { mode: 'ai', matchSite: null };
  }, [inputValue, selectedContexts.length, compareMode, pinnedSites]);

  // Global Keyboard & Wheel Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSettingsOpen(false);
        setDrawerOpen(false);
        setCmdKContexts(settings.autoAttachCurrentPage ? [CONTEXT_ITEMS[0]] : []);
        setCmdKOpen((prev) => !prev);
        setTimeout(() => cmdKInputRef.current?.focus(), 60);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setCmdKOpen(false);
        setDrawerOpen(false);
        setSettingsOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (mentionOpen) {
          setMentionOpen(false);
        } else if (cmdKOpen) {
          setCmdKOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (drawerOpen) {
          setDrawerOpen(false);
        } else if (viewMode === 'chat') {
          setViewMode('idle');
          setReviewState('idle');
          setReviewData(null);
        } else if (zenMode) {
          setZenMode(false);
        }
      }
    };

    const handleWheel = (e) => {
      if (viewMode !== 'idle' || cmdKOpen || settingsOpen || isZenActive) return;
      if (e.deltaY > 45 && !drawerOpen) {
        setDrawerOpen(true);
      } else if (e.deltaY < -45 && drawerOpen) {
        const target = e.target;
        const scrollable = target.closest?.('[data-drawer-scroll="true"]');
        if (!scrollable || scrollable.scrollTop <= 0) {
          setDrawerOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [
    mentionOpen,
    cmdKOpen,
    settingsOpen,
    drawerOpen,
    viewMode,
    zenMode,
    isZenActive,
    settings.autoAttachCurrentPage,
  ]);

  // Cleanup Stream Timer on Unmount
  useEffect(() => {
    return () => {
      if (streamTimerRef.current) clearInterval(streamTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Launch Chat Stage (Default: Single Model; Optional: Multi-Model Split)
  const launchChatStage = useCallback(
    (queryText, ctxList, forceMulti = false) => {
      const finalQuery = queryText.trim() || '请帮我总结已挂载上下文的核心要点';
      const useMulti = forceMulti || compareMode;
      const modelsToRun = useMulti
        ? MODEL_ENSEMBLES[ensembleIdx].models
        : [SINGLE_MODELS[singleModelIdx]];

      setActiveQuery(finalQuery);
      setActiveContexts(ctxList);
      setActiveModels(modelsToRun);
      setViewMode('chat');
      setDrawerOpen(false);
      setCmdKOpen(false);
      setMentionOpen(false);
      setReviewState('idle');
      setReviewData(null);

      const fullTexts = modelsToRun.map((m) => generateModelAnswer(m.id, finalQuery, ctxList));
      setStreamTexts(modelsToRun.map(() => ''));
      setIsStreaming(true);

      if (streamTimerRef.current) clearInterval(streamTimerRef.current);
      const indices = modelsToRun.map(() => 0);

      streamTimerRef.current = setInterval(() => {
        let allDone = true;
        const nextTexts = fullTexts.map((full, i) => {
          indices[i] = Math.min(full.length, indices[i] + (i === 0 ? 11 : 9));
          if (indices[i] < full.length) allDone = false;
          return full.slice(0, indices[i]);
        });
        setStreamTexts(nextTexts);
        if (allDone) {
          clearInterval(streamTimerRef.current);
          setIsStreaming(false);
        }
      }, 22);
    },
    [compareMode, ensembleIdx, singleModelIdx]
  );

  // Progressive Disclosure: Pull a second model into an existing single-model chat
  const addSecondModelToCompare = () => {
    if (activeModels.length >= 2) return;
    const first = activeModels[0];
    const second = SINGLE_MODELS.find((m) => m.id !== first.id) || SINGLE_MODELS[1];
    const nextModels = [first, second];
    setActiveModels(nextModels);
    setReviewState('idle');
    setReviewData(null);

    const fullSecond = generateModelAnswer(second.id, activeQuery, activeContexts);
    setStreamTexts((prev) => [prev[0] || '', '']);
    setIsStreaming(true);

    if (streamTimerRef.current) clearInterval(streamTimerRef.current);
    let idx2 = 0;
    streamTimerRef.current = setInterval(() => {
      idx2 = Math.min(fullSecond.length, idx2 + 10);
      setStreamTexts((prev) => [prev[0] || '', fullSecond.slice(0, idx2)]);
      if (idx2 >= fullSecond.length) {
        clearInterval(streamTimerRef.current);
        setIsStreaming(false);
      }
    }, 22);
  };

  // Trigger Cross-Review Synthesis (Only available when 2+ models are active)
  const triggerCrossReview = () => {
    if (reviewState === 'loading' || activeModels.length < 2) return;
    setReviewState('loading');
    setTimeout(() => {
      setReviewData(generateCrossReview(activeModels, activeQuery, activeContexts));
      setReviewState('done');
    }, 650);
  };

  // Submit Omni-Box
  const handleSubmit = (e, forceAi = false) => {
    if (e) e.preventDefault();
    if (!inputValue.trim() && selectedContexts.length === 0) return;

    if (!forceAi && intent.mode === 'direct' && intent.matchSite) {
      showToast(`极速直达 → ${intent.matchSite.name}`);
      setInputValue('');
      return;
    }

    if (!forceAi && intent.mode === 'search') {
      showToast(`${currentSearchEngine.name} 搜索 → 「${inputValue.trim()}」`);
      setInputValue('');
      return;
    }

    launchChatStage(inputValue, selectedContexts);
  };

  // Handle Omni-Box Input Change & @ Trigger
  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputValue(val);
    const match = val.match(/(?:^|\s)@([^\s]*)$/);
    if (match) {
      setMentionOpen(true);
      setMentionQuery(match[1]);
      setMentionActiveIdx(0);
    } else {
      setMentionOpen(false);
    }
  };

  // Select @ Context Item
  const attachContext = (item) => {
    if (!selectedContexts.some((c) => c.id === item.id)) {
      setSelectedContexts((prev) => [...prev, item]);
    }
    setInputValue((prev) => prev.replace(/(?:^|\s)@([^\s]*)$/, (m) => (m.startsWith(' ') ? ' ' : '')));
    setMentionOpen(false);
    setMentionQuery('');
    inputRef.current?.focus();
  };

  // Omni-Box Keyboard Navigation
  const handleOmniKeyDown = (e) => {
    if (mentionOpen && filteredContexts.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev + 1) % filteredContexts.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev - 1 + filteredContexts.length) % filteredContexts.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        attachContext(filteredContexts[mentionActiveIdx] || filteredContexts[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionOpen(false);
        return;
      }
    }

    if (e.key === 'Tab' && !mentionOpen) {
      e.preventDefault();
      if (e.shiftKey) {
        setCompareMode((prev) => !prev);
      } else if (compareMode) {
        setEnsembleIdx((prev) => (prev + 1) % MODEL_ENSEMBLES.length);
      } else {
        setSingleModelIdx((prev) => (prev + 1) % SINGLE_MODELS.length);
      }
      return;
    }

    if (e.key === 'Backspace' && inputValue === '' && selectedContexts.length > 0) {
      setSelectedContexts((prev) => prev.slice(0, -1));
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey && intent.mode === 'search') {
        handleSubmit(null, true);
      } else {
        handleSubmit(null, false);
      }
    }
  };

  // Sample Prompt Click (Tailored to 80% Search + Single AI + Direct)
  const applySample = (sampleType) => {
    setCompareMode(false);
    if (sampleType === 'search') {
      setSelectedContexts([]);
      setInputValue('rust tokio 教程');
    } else if (sampleType === 'pr') {
      setSelectedContexts([CONTEXT_ITEMS[0]]);
      setInputValue('帮我总结核心改动与潜在风险');
    } else if (sampleType === 'url') {
      setSelectedContexts([]);
      setInputValue('github.com/apache/arrow-rs');
    }
    inputRef.current?.focus();
  };

  // Clock Formatting
  const hoursRaw = now.getHours();
  const displayHours = settings.clock24h
    ? String(hoursRaw).padStart(2, '0')
    : String(hoursRaw % 12 || 12).padStart(2, '0');
  const displayMinutes = String(now.getMinutes()).padStart(2, '0');
  const displaySeconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = hoursRaw >= 12 ? 'PM' : 'AM';
  const dateString = now.toLocaleDateString('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });

  // Design System Surface Classes
  const pageBg = isDark ? 'bg-[#09090B] text-zinc-100' : 'bg-[#F5F4F0] text-zinc-900';
  const glassSurface = isDark
    ? 'bg-zinc-900/72 border-white/[0.08] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]'
    : 'bg-white/82 border-zinc-900/[0.09] shadow-[0_20px_50px_-16px_rgba(24,24,27,0.12)]';
  const subtleCard = isDark
    ? 'bg-zinc-900/55 border-white/[0.07] hover:bg-zinc-800/70 hover:border-white/[0.14]'
    : 'bg-white/65 border-zinc-900/[0.08] hover:bg-white/95 hover:border-zinc-900/[0.16]';

  const auraBorder =
    intent.mode === 'direct'
      ? isDark
        ? 'ring-1 ring-emerald-400/35 border-emerald-400/40'
        : 'ring-1 ring-emerald-600/30 border-emerald-600/40'
      : intent.mode === 'search'
      ? isDark
        ? 'ring-1 ring-sky-400/35 border-sky-400/40'
        : 'ring-1 ring-sky-600/30 border-sky-600/40'
      : isFocused
      ? isDark
        ? 'ring-1 ring-amber-200/25 border-white/[0.16]'
        : 'ring-1 ring-zinc-900/20 border-zinc-900/25'
      : '';

  return (
    <div
      className={`relative min-h-screen w-full overflow-x-hidden select-none transition-colors duration-500 ${pageBg}`}
    >
      {/* Custom Keyframes & Scrollbar */}
      <style>{`
        .font-mono-num { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
        .zen-ease { transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
        @keyframes enterFade {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-enter { animation: enterFade 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        @keyframes colonPulse {
          0%, 100% { opacity: 0.9; }
          50% { opacity: 0.25; }
        }
        .animate-colon { animation: colonPulse 2s ease-in-out infinite; }
        .custom-scroll::-webkit-scrollbar { width: 5px; height: 5px; }
        .custom-scroll::-webkit-scrollbar-thumb { background: rgba(128,128,128,0.28); border-radius: 999px; }
      `}</style>

      {/* Subtle Ambient Radial Glow */}
      <div
        className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-700"
        style={{
          background: isDark
            ? 'radial-gradient(60% 45% at 50% 28%, rgba(251, 191, 36, 0.045), transparent 70%), radial-gradient(45% 40% at 80% 80%, rgba(56, 189, 248, 0.035), transparent 70%)'
            : 'radial-gradient(60% 45% at 50% 25%, rgba(24, 24, 27, 0.035), transparent 70%)',
        }}
      />

      {/* Living Interactive ASCII Wave Canvas */}
      <AsciiWaveCanvas
        theme={theme}
        enabled={settings.asciiWaveEnabled}
        intensity={settings.asciiIntensity}
        dimmed={
          settings.focusDimEnabled &&
          (isFocused || viewMode === 'chat' || drawerOpen || cmdKOpen || settingsOpen || isZenActive)
        }
      />

      {/* ====================================================================
          TOP NAVIGATION BAR (Fades away smoothly in Zen Mode)
         ==================================================================== */}
      <header
        className={`relative z-20 flex items-center justify-between px-5 sm:px-8 pt-5 pb-2 transition-all duration-500 zen-ease ${
          isZenActive ? 'opacity-0 -translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Left: Brand Monogram */}
        <button
          type="button"
          onClick={() => {
            setViewMode('idle');
            setDrawerOpen(false);
            setZenMode(false);
          }}
          className="flex items-center gap-2.5 group cursor-pointer"
        >
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center border text-xs font-mono font-bold transition-transform group-hover:scale-105 ${
              isDark
                ? 'bg-zinc-900/90 border-white/15 text-amber-200'
                : 'bg-zinc-900 border-zinc-900 text-amber-100'
            }`}
          >
            B
          </div>
          <span className="text-xs font-semibold tracking-[0.14em] uppercase opacity-80">
            Baseplate
          </span>
        </button>

        {/* Center: Clickable Architectural Monospace Clock -> Triggers Zen Mode */}
        <button
          type="button"
          onClick={() => {
            if (viewMode === 'chat') setViewMode('idle');
            setDrawerOpen(false);
            setZenMode(true);
          }}
          className={`hidden sm:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border transition-all cursor-pointer group ${
            isDark
              ? 'border-transparent hover:border-white/10 hover:bg-white/[0.04]'
              : 'border-transparent hover:border-zinc-900/10 hover:bg-zinc-900/[0.04]'
          }`}
          title="点击进入极简专注态（仅留时间与搜索框）"
        >
          <span className="font-mono-num text-[15px] font-medium tracking-wider">
            {displayHours}:{displayMinutes}
            {!settings.clock24h && <span className="ml-1 text-[10px] opacity-60">{ampm}</span>}
          </span>
          <span className="w-1 h-1 rounded-full bg-current opacity-25" />
          <span className="text-xs opacity-55 group-hover:opacity-85 transition-opacity">
            {dateString}
          </span>
        </button>

        {/* Right: Cmd+K Preview, Theme Switch, Settings */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCmdKContexts(settings.autoAttachCurrentPage ? [CONTEXT_ITEMS[0]] : []);
              setCmdKOpen(true);
              setTimeout(() => cmdKInputRef.current?.focus(), 60);
            }}
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${subtleCard}`}
            title="预览任意网页内的全局命令栏 (Cmd/Ctrl + K)"
          >
            <Command className="w-3 h-3 opacity-70" />
            <span>网页浮层</span>
            <kbd className="ml-0.5 px-1 rounded bg-current/10 font-mono-num text-[10px] opacity-75">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'obsidian' ? 'alabaster' : 'obsidian'))}
            className={`p-2 rounded-lg border transition-all cursor-pointer ${subtleCard}`}
            title={isDark ? '切换至宣纸浅色' : '切换至暗曜深色'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-200" /> : <Moon className="w-3.5 h-3.5 text-zinc-700" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`p-2 rounded-lg border transition-all cursor-pointer ${subtleCard}`}
            title="打开设置中心 (Cmd/Ctrl + ,)"
          >
            <Settings className="w-3.5 h-3.5 opacity-80" />
          </button>
        </div>
      </header>

      {/* ====================================================================
          MAIN STAGE (ZEN CLOCK + OMNI-BOX + AMBIENT DOCK / CHAT STAGE)
         ==================================================================== */}
      <main
        className={`relative z-10 flex flex-col items-center px-4 sm:px-6 transition-all duration-500 zen-ease ${
          drawerOpen || settingsOpen ? 'scale-[0.96] opacity-30 pointer-events-none' : 'scale-100 opacity-100'
        } ${
          viewMode === 'chat'
            ? 'pt-3 pb-10'
            : isZenActive
            ? 'pt-[14vh] sm:pt-[17vh]'
            : 'pt-[18vh] sm:pt-[22vh]'
        }`}
      >
        {/* ------------------ ZEN ENLARGED CLOCK HERO ------------------ */}
        {viewMode === 'idle' && (
          <div
            className={`flex flex-col items-center transition-all duration-500 zen-ease overflow-hidden ${
              isZenActive
                ? 'max-h-56 opacity-100 mb-9 scale-100'
                : 'max-h-0 opacity-0 mb-0 scale-95 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() => setZenMode(false)}
              className="group flex flex-col items-center cursor-pointer focus:outline-none"
              title="点击时间或按 Esc 退出极简专注态"
            >
              <div className="flex items-baseline font-mono-num font-light tracking-[-0.04em] leading-none">
                <span className="text-[76px] sm:text-[108px]">{displayHours}</span>
                <span className="text-[68px] sm:text-[96px] mx-1.5 animate-colon">:</span>
                <span className="text-[76px] sm:text-[108px]">{displayMinutes}</span>
                {settings.zenShowSeconds && (
                  <span className="text-[24px] sm:text-[32px] ml-3 opacity-35 font-normal">
                    {displaySeconds}
                  </span>
                )}
                {!settings.clock24h && (
                  <span className="text-sm sm:text-base ml-2.5 opacity-45 font-medium tracking-widest">
                    {ampm}
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs tracking-[0.2em] uppercase opacity-40 group-hover:opacity-80 transition-opacity">
                <span>{dateString}</span>
                <span>·</span>
                <span>点击时间或按 ESC 恢复</span>
              </div>
            </button>
          </div>
        )}

        {/* ------------------ LEVITATING OMNI-BOX ------------------ */}
        <div
          className={`w-full transition-all duration-500 zen-ease ${
            viewMode === 'idle'
              ? 'max-w-2xl'
              : activeModels.length >= 2
              ? 'max-w-5xl'
              : 'max-w-3xl'
          }`}
        >
          <div
            className={`relative rounded-2xl border backdrop-blur-2xl transition-all duration-300 ${glassSurface} ${auraBorder}`}
          >
            {/* Attached @ Context Pills */}
            {selectedContexts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 px-3.5 pt-3 pb-0.5">
                {selectedContexts.map((ctx) => (
                  <span
                    key={ctx.id}
                    className={`inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg text-[11px] font-medium border animate-enter ${
                      isDark
                        ? 'bg-amber-200/[0.09] border-amber-200/25 text-amber-100'
                        : 'bg-zinc-900/[0.07] border-zinc-900/15 text-zinc-800'
                    }`}
                  >
                    {ctx.type === 'group' ? (
                      <Layers className="w-3 h-3 opacity-80" />
                    ) : ctx.type === 'clipboard' ? (
                      <Clipboard className="w-3 h-3 opacity-80" />
                    ) : (
                      <FileCode2 className="w-3 h-3 opacity-80" />
                    )}
                    <span className="max-w-[190px] truncate">{ctx.shortTitle}</span>
                    <span className="opacity-45 font-mono-num text-[10px]">{ctx.tokens}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedContexts((prev) => prev.filter((item) => item.id !== ctx.id))
                      }
                      className="p-0.5 rounded hover:bg-current/15 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Main Input Row */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2.5 px-4 py-3.5">
              {/* Dynamic Intent Icon */}
              <div
                className={`flex items-center justify-center w-6 h-6 rounded-md shrink-0 transition-colors ${
                  intent.mode === 'direct'
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-emerald-600/10 text-emerald-700'
                    : intent.mode === 'search'
                    ? isDark
                      ? 'bg-sky-500/15 text-sky-400'
                      : 'bg-sky-600/10 text-sky-700'
                    : isDark
                    ? 'bg-amber-200/10 text-amber-200'
                    : 'bg-zinc-900/[0.07] text-zinc-800'
                }`}
              >
                {intent.mode === 'direct' ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : intent.mode === 'search' ? (
                  <Search className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
              </div>

              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={handleInputChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setTimeout(() => setIsFocused(false), 120)}
                onKeyDown={handleOmniKeyDown}
                placeholder="搜索网页、直接提问，或键入 @ 挂载标签页上下文..."
                className={`w-full bg-transparent text-[15px] sm:text-[16px] focus:outline-none select-text ${
                  isDark ? 'text-zinc-100 placeholder:text-zinc-500' : 'text-zinc-900 placeholder:text-zinc-400'
                }`}
              />

              {/* Action Badge / Submit Button */}
              <button
                type="submit"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-all cursor-pointer ${
                  intent.mode === 'direct'
                    ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                    : intent.mode === 'search'
                    ? 'bg-sky-500 text-zinc-950 hover:bg-sky-400'
                    : isDark
                    ? 'bg-zinc-100 text-zinc-950 hover:bg-white'
                    : 'bg-zinc-900 text-zinc-50 hover:bg-zinc-800'
                }`}
              >
                <span>
                  {intent.mode === 'direct'
                    ? '直达'
                    : intent.mode === 'search'
                    ? `${currentSearchEngine.name} 搜索`
                    : compareMode
                    ? '多平台对比'
                    : `问 ${currentSingleModel.name.split(' ')[0]}`}
                </span>
                <CornerDownLeft className="w-3 h-3 opacity-75" />
              </button>
            </form>

            {/* Instant Direct Jump Suggestion Bar */}
            {intent.mode === 'direct' && intent.matchSite && (
              <div
                className={`mx-3.5 mb-3 px-3 py-2 rounded-xl border flex items-center justify-between text-xs animate-enter ${
                  isDark
                    ? 'bg-emerald-500/[0.08] border-emerald-400/20 text-emerald-200'
                    : 'bg-emerald-600/[0.07] border-emerald-600/20 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Globe className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="font-medium truncate">{intent.matchSite.name}</span>
                  <span className="opacity-60 font-mono-num text-[11px] truncate">{intent.matchSite.url}</span>
                </div>
                <span className="text-[11px] opacity-75 shrink-0 ml-2">Enter 直达 ↵</span>
              </div>
            )}

            {/* Omni-Box Bottom Telemetry (Clean Default: @Context + Single Model; Multi-Platform Tucked Away) */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-t text-[11px] ${
                isDark ? 'border-white/[0.06] text-zinc-400' : 'border-zinc-900/[0.07] text-zinc-500'
              }`}
            >
              <div className="flex items-center gap-2 flex-wrap">
                {/* @ Context Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMentionOpen((prev) => !prev);
                    setMentionQuery('');
                    inputRef.current?.focus();
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                    mentionOpen
                      ? isDark
                        ? 'bg-white/10 border-white/20 text-zinc-100'
                        : 'bg-zinc-900/10 border-zinc-900/20 text-zinc-900'
                      : isDark
                      ? 'border-white/[0.07] hover:bg-white/[0.05] text-zinc-300'
                      : 'border-zinc-900/[0.08] hover:bg-zinc-900/[0.05] text-zinc-700'
                  }`}
                >
                  <AtSign className="w-3 h-3" />
                  <span>上下文</span>
                </button>

                {/* Primary Single Model Switcher (Default) OR Multi-Platform Ensemble (On Demand) */}
                {!compareMode ? (
                  <button
                    type="button"
                    onClick={() => setSingleModelIdx((prev) => (prev + 1) % SINGLE_MODELS.length)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                      isDark
                        ? 'border-white/[0.07] hover:bg-white/[0.05] text-zinc-200'
                        : 'border-zinc-900/[0.08] hover:bg-zinc-900/[0.05] text-zinc-800'
                    }`}
                    title="按 Tab 键秒切主力单模型"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: currentSingleModel.color }}
                    />
                    <span className="font-medium">{currentSingleModel.name}</span>
                    <kbd
                      className={`ml-0.5 px-1 py-0.2 rounded text-[9px] font-mono-num ${
                        isDark ? 'bg-white/[0.08] text-zinc-400' : 'bg-zinc-900/[0.07] text-zinc-500'
                      }`}
                    >
                      Tab
                    </kbd>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEnsembleIdx((prev) => (prev + 1) % MODEL_ENSEMBLES.length)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-amber-200/[0.08] border-amber-200/25 text-amber-100'
                          : 'bg-zinc-900/[0.07] border-zinc-900/20 text-zinc-900'
                      }`}
                      title="按 Tab 切换对比组合"
                    >
                      <span className="flex items-center -space-x-1">
                        {currentEnsemble.models.map((m) => (
                          <span
                            key={m.id}
                            className="w-2 h-2 rounded-full ring-1 ring-black/40"
                            style={{ backgroundColor: m.color }}
                          />
                        ))}
                      </span>
                      <span className="font-medium">
                        {currentEnsemble.models.map((m) => m.name.split(' ')[0]).join(' + ')}
                      </span>
                      <kbd
                        className={`ml-0.5 px-1 py-0.2 rounded text-[9px] font-mono-num ${
                          isDark ? 'bg-white/10 text-amber-200/80' : 'bg-zinc-900/10 text-zinc-600'
                        }`}
                      >
                        Tab
                      </kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareMode(false)}
                      className="p-1 rounded hover:bg-current/10 opacity-60 hover:opacity-100 cursor-pointer"
                      title="退出多平台，回到单模型"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Right Subtle Hint: Search->AI shortcut OR On-Demand Multi-Platform Toggle */}
              <div className="flex items-center gap-2">
                {intent.mode === 'search' ? (
                  <button
                    type="button"
                    onClick={() => handleSubmit(null, true)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                      isDark
                        ? 'hover:bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
                        : 'hover:bg-zinc-900/[0.05] text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    <span>改问 {currentSingleModel.name.split(' ')[0]}</span>
                    <kbd className="font-mono-num text-[9px] opacity-70">⇧↵</kbd>
                  </button>
                ) : (
                  !compareMode && (
                    <button
                      type="button"
                      onClick={() => setCompareMode(true)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        isDark
                          ? 'hover:bg-white/[0.05] text-zinc-500 hover:text-zinc-200'
                          : 'hover:bg-zinc-900/[0.05] text-zinc-400 hover:text-zinc-800'
                      }`}
                      title="按 Shift+Tab 按需开启多平台对比"
                    >
                      <Columns2 className="w-3 h-3" />
                      <span>多平台对比</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* @ Context Floating Autocomplete Dropdown */}
            {mentionOpen && (
              <div
                className={`absolute left-0 right-0 top-full mt-2 z-40 rounded-2xl border backdrop-blur-2xl overflow-hidden animate-enter ${glassSurface}`}
              >
                <div
                  className={`flex items-center justify-between px-3.5 py-2 border-b text-[11px] ${
                    isDark ? 'border-white/[0.06] text-zinc-400' : 'border-zinc-900/[0.07] text-zinc-500'
                  }`}
                >
                  <span>选择浏览器上下文（支持标题 / 拼音过滤）</span>
                  <span className="font-mono-num text-[10px] opacity-65">↑↓ 选择 · ↵ 挂载</span>
                </div>
                <div className="max-h-64 overflow-y-auto custom-scroll p-1.5">
                  {filteredContexts.length === 0 ? (
                    <div className="py-6 text-center text-xs opacity-50">没有匹配的标签页或剪贴板上下文</div>
                  ) : (
                    filteredContexts.map((item, idx) => {
                      const active = idx === mentionActiveIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setMentionActiveIdx(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            attachContext(item);
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            active
                              ? isDark
                                ? 'bg-white/[0.09] text-zinc-100'
                                : 'bg-zinc-900/[0.08] text-zinc-900'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                isDark ? 'bg-white/[0.06]' : 'bg-zinc-900/[0.06]'
                              }`}
                            >
                              {item.type === 'group' ? (
                                <Layers className="w-3.5 h-3.5 text-amber-300" />
                              ) : item.type === 'clipboard' ? (
                                <Clipboard className="w-3.5 h-3.5 text-sky-400" />
                              ) : (
                                <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{item.title}</div>
                              <div className="text-[11px] opacity-50 truncate font-mono-num">{item.url}</div>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono-num opacity-55 shrink-0">
                            ~{item.tokens} tok
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sample Prompt Chips (only when idle, empty & not in Zen Mode) */}
          {viewMode === 'idle' && !inputValue && selectedContexts.length === 0 && (
            <div
              className={`mt-3.5 flex flex-wrap items-center justify-center gap-2 transition-all duration-500 zen-ease ${
                isZenActive ? 'opacity-0 translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'
              }`}
            >
              {[
                { key: 'search', label: '搜索 · rust tokio 教程' },
                { key: 'pr', label: '@PR 帮我总结核心改动' },
                { key: 'url', label: '直达 · github.com/apache/arrow-rs' },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => applySample(chip.key)}
                  className={`px-3 py-1 rounded-full border text-[11px] transition-all cursor-pointer ${
                    isDark
                      ? 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.15]'
                      : 'border-zinc-900/[0.08] bg-white/50 text-zinc-600 hover:text-zinc-900 hover:border-zinc-900/20'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ====================================================================
            AMBIENT DOCK (Recent Sessions + Active Tab Group + Minimal Pinned)
           ==================================================================== */}
        {viewMode === 'idle' && settings.showAmbientDock && (
          <section
            className={`w-full max-w-2xl mt-12 space-y-5 transition-all duration-500 zen-ease ${
              isZenActive
                ? 'opacity-0 translate-y-8 pointer-events-none'
                : 'opacity-100 translate-y-0'
            }`}
          >
            {/* Row 1: Continue Recent AI Session & Active Tab Group Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Continue Last Session */}
              <button
                type="button"
                onClick={() =>
                  launchChatStage(RECENT_SESSIONS[0].title, [RECENT_SESSIONS[0].context], false)
                }
                className={`group flex items-center justify-between p-3.5 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-xl ${subtleCard}`}
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider opacity-50 mb-1">
                    <History className="w-3 h-3" />
                    <span>继续刚才的对话 · {RECENT_SESSIONS[0].time}</span>
                  </div>
                  <div className="text-xs font-medium truncate">{RECENT_SESSIONS[0].title}</div>
                </div>
                <ArrowUpRight className="w-4 h-4 opacity-40 group-hover:opacity-90 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
              </button>

              {/* Active Tab Group One-Click Summary */}
              <button
                type="button"
                onClick={() => {
                  launchChatStage('一键汇总当前标签组的 4 个页面，提炼核心结论与分歧', [CONTEXT_ITEMS[3]], false);
                }}
                className={`group flex items-center justify-between p-3.5 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-xl ${subtleCard}`}
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider opacity-50 mb-1">
                    <Layers className="w-3 h-3 text-amber-400" />
                    <span>活跃标签组 · 一键提炼</span>
                  </div>
                  <div className="text-xs font-medium truncate">Rust 性能优化调研（4 个已打开页面）</div>
                </div>
                <Sparkles className="w-4 h-4 opacity-40 group-hover:opacity-90 text-amber-300 transition-all shrink-0" />
              </button>
            </div>

            {/* Row 2: Minimalist Monogram Pinned Sites (Max 6) */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {pinnedSites.slice(0, 6).map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => showToast(`已打开 ${site.name} (${site.url})`)}
                  className={`group flex items-center gap-2 px-3 py-2 rounded-xl border transition-all cursor-pointer backdrop-blur-xl ${subtleCard}`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center font-mono text-[10px] font-semibold ${
                      isDark ? 'bg-white/[0.08] text-zinc-200' : 'bg-zinc-900/[0.08] text-zinc-800'
                    }`}
                  >
                    {site.mono}
                  </span>
                  <span className="text-xs font-medium opacity-80 group-hover:opacity-100">
                    {site.name}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ====================================================================
            CHAT STAGE: SINGLE-MODEL FOCUS BY DEFAULT -> EXPANDS TO SPLIT + CROSS-REVIEW ON DEMAND
           ==================================================================== */}
        {viewMode === 'chat' && (
          <section
            className={`w-full mt-5 space-y-4 animate-enter transition-all duration-500 zen-ease ${
              activeModels.length >= 2 ? 'max-w-5xl' : 'max-w-3xl'
            }`}
          >
            {/* Chat Stage Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('idle');
                    setReviewState('idle');
                    setReviewData(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${subtleCard}`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回</span>
                </button>
                <div className="text-xs opacity-60 truncate">
                  <span className={isDark ? 'text-zinc-200' : 'text-zinc-900'}>{activeQuery}</span>
                </div>
              </div>

              {/* Progressive Action: Single Model -> "+ 拉另一模型对比"; Multi-Model -> "⚡ 交叉评审" */}
              {activeModels.length === 1 ? (
                <button
                  type="button"
                  onClick={addSecondModelToCompare}
                  disabled={isStreaming}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer disabled:opacity-40 ${subtleCard}`}
                >
                  <Columns2 className="w-3.5 h-3.5 opacity-80" />
                  <span>
                    + 拉 {(SINGLE_MODELS.find((m) => m.id !== activeModels[0].id) || SINGLE_MODELS[1]).name.split(' ')[0]} 对比
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={triggerCrossReview}
                  disabled={isStreaming}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer disabled:opacity-40 ${
                    isDark
                      ? 'bg-amber-200 text-zinc-950 hover:bg-amber-100 shadow-[0_0_24px_rgba(253,230,138,0.18)]'
                      : 'bg-zinc-900 text-amber-100 hover:bg-zinc-800 shadow-md'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>
                    {reviewState === 'loading'
                      ? '正在交叉评审...'
                      : reviewState === 'done'
                      ? '重新交叉评审'
                      : '⚡ 交叉评审'}
                  </span>
                </button>
              )}
            </div>

            {/* Cross-Review Synthesis Card (only when triggered in 2-model compare mode) */}
            {activeModels.length >= 2 && reviewState !== 'idle' && (
              <div
                className={`rounded-2xl border p-4 sm:p-5 backdrop-blur-2xl animate-enter ${
                  isDark
                    ? 'bg-amber-200/[0.06] border-amber-200/25 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.6)]'
                    : 'bg-amber-50/90 border-amber-700/20 shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Scale className={`w-4 h-4 ${isDark ? 'text-amber-200' : 'text-amber-700'}`} />
                    <span>交叉评审终审报告 · 裁判：{settings.judgeModel}</span>
                  </div>
                  <span className="font-mono-num text-[10px] opacity-60">CROSS-REVIEW</span>
                </div>

                {reviewState === 'loading' ? (
                  <div className="space-y-2 py-2">
                    <div className="h-3 w-3/4 rounded bg-current opacity-10 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-current opacity-10 animate-pulse" />
                  </div>
                ) : (
                  reviewData && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[13px]">
                      <div
                        className={`p-3 rounded-xl border ${
                          isDark ? 'bg-black/25 border-white/[0.06]' : 'bg-white/75 border-zinc-900/[0.06]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-500 mb-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" /> 核心共识
                        </div>
                        <p className="opacity-85 leading-relaxed">{reviewData.consensus}</p>
                      </div>
                      <div
                        className={`p-3 rounded-xl border ${
                          isDark ? 'bg-black/25 border-white/[0.06]' : 'bg-white/75 border-zinc-900/[0.06]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-500 mb-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" /> 关键分歧
                        </div>
                        <p className="opacity-85 leading-relaxed">{reviewData.divergence}</p>
                      </div>
                      <div
                        className={`p-3 rounded-xl border ${
                          isDark ? 'bg-black/25 border-white/[0.06]' : 'bg-white/75 border-zinc-900/[0.06]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-400 mb-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> 终审结论
                        </div>
                        <div className="opacity-90">{renderFormattedText(reviewData.verdict)}</div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* 1-Column Focused Reading Pane OR 2-Column Split-Pane */}
            <div className={`grid grid-cols-1 ${activeModels.length >= 2 ? 'md:grid-cols-2' : ''} gap-4`}>
              {activeModels.map((model, idx) => (
                <div
                  key={model.id}
                  className={`flex flex-col rounded-2xl border backdrop-blur-2xl overflow-hidden animate-enter ${glassSurface}`}
                >
                  {/* Model Pane Header */}
                  <div
                    className={`flex items-center justify-between px-4 py-3 border-b ${
                      isDark ? 'border-white/[0.06]' : 'border-zinc-900/[0.07]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: model.color }} />
                      <span className="text-[13px] font-semibold">{model.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          isDark ? 'bg-white/[0.06] text-zinc-400' : 'bg-zinc-900/[0.06] text-zinc-600'
                        }`}
                      >
                        {model.badge}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isStreaming && (
                        <span className="text-[10px] font-mono-num opacity-60 animate-pulse">STREAMING</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(streamTexts[idx] || '');
                          showToast(`已复制 ${model.name} 回复`);
                        }}
                        className="p-1 rounded hover:bg-white/10 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                        title="复制回复"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Model Stream Body */}
                  <div className="p-4 sm:p-5 text-[13.5px] min-h-[220px] max-h-[440px] overflow-y-auto custom-scroll select-text">
                    {renderFormattedText(streamTexts[idx] || '')}
                    {isStreaming && (
                      <span className="inline-block w-1.5 h-4 ml-0.5 align-middle bg-current opacity-70 animate-pulse" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* ====================================================================
          BOTTOM DRAWER HINT (Idle & Non-Zen Only)
         ==================================================================== */}
      {viewMode === 'idle' && (
        <div
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-20 transition-all duration-500 zen-ease ${
            drawerOpen || isZenActive || settingsOpen
              ? 'opacity-0 translate-y-4 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[11px] backdrop-blur-xl transition-all cursor-pointer ${subtleCard}`}
          >
            <ChevronUp className="w-3.5 h-3.5 opacity-60" />
            <span className="opacity-75">向下滚动打开工作区抽屉（书签 · 全部站点 · 工具）</span>
          </button>
        </div>
      )}

      {/* ====================================================================
          ZERO-FRICTION WORKSPACE DRAWER LAYER
         ==================================================================== */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/35 backdrop-blur-sm animate-enter"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            data-drawer-scroll="true"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl max-h-[78vh] rounded-t-3xl border-t border-x backdrop-blur-2xl overflow-y-auto custom-scroll p-6 ${glassSurface}`}
          >
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                {[
                  { id: 'sites', label: '全部站点', icon: LayoutGrid },
                  { id: 'bookmarks', label: '精选书签', icon: Bookmark },
                  { id: 'tools', label: '快捷工具', icon: Braces },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDrawerTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        drawerTab === tab.id
                          ? isDark
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'bg-zinc-900 text-white'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-current/10 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerTab === 'sites' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {pinnedSites.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => showToast(`已打开 ${site.name}`)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${subtleCard}`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                        isDark ? 'bg-white/[0.08]' : 'bg-zinc-900/[0.08]'
                      }`}
                    >
                      {site.mono}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{site.name}</div>
                      <div className="text-[10px] opacity-50 truncate font-mono-num">
                        {site.url.replace(/^https?:\/\//, '')}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {drawerTab === 'bookmarks' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BOOKMARKS.map((bm) => (
                  <button
                    key={bm.title}
                    type="button"
                    onClick={() => showToast(`打开书签 → ${bm.title}`)}
                    className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${subtleCard}`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-medium truncate">{bm.title}</div>
                      <div className="text-[11px] opacity-50 font-mono-num truncate">{bm.url}</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-current/10 opacity-70 shrink-0">
                      {bm.folder}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {drawerTab === 'tools' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-2xl border ${subtleCard}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Braces className="w-3.5 h-3.5" /> JSON 极速格式化
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          setJsonToolText(JSON.stringify(JSON.parse(jsonToolText), null, 2));
                          showToast('JSON 格式化成功');
                        } catch {
                          showToast('JSON 语法无效，请检查');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] bg-current/10 hover:bg-current/20 cursor-pointer"
                    >
                      格式化
                    </button>
                  </div>
                  <textarea
                    value={jsonToolText}
                    onChange={(e) => setJsonToolText(e.target.value)}
                    rows={5}
                    className="w-full rounded-xl bg-black/20 p-2.5 font-mono text-[11.5px] focus:outline-none select-text"
                  />
                </div>
                <div className={`p-4 rounded-2xl border ${subtleCard}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <StickyNote className="w-3.5 h-3.5" /> 临时草稿纸
                    </span>
                    <span className="text-[10px] opacity-50">自动本地保存</span>
                  </div>
                  <textarea
                    value={scratchpad}
                    onChange={(e) => setScratchpad(e.target.value)}
                    rows={5}
                    className="w-full rounded-xl bg-black/20 p-2.5 text-xs leading-relaxed focus:outline-none select-text"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          GLOBAL CMD+K IN-PAGE COMMAND BAR PREVIEW
         ==================================================================== */}
      {cmdKOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[16vh] px-4 bg-black/55 backdrop-blur-md animate-enter"
          onClick={() => setCmdKOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl rounded-2xl border backdrop-blur-2xl overflow-hidden ${glassSurface}`}
          >
            <div
              className={`flex items-center justify-between px-4 py-2.5 border-b text-[11px] ${
                isDark ? 'border-white/[0.06] text-zinc-400' : 'border-zinc-900/[0.07] text-zinc-500'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Command className="w-3.5 h-3.5" />
                <span>全局网页命令栏预览（任意网页按 ⌘K 唤起）</span>
              </span>
              <button
                type="button"
                onClick={() => setCmdKOpen(false)}
                className="p-1 rounded hover:bg-current/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {cmdKContexts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {cmdKContexts.map((ctx) => (
                  <span
                    key={ctx.id}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      isDark
                        ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200'
                        : 'bg-emerald-600/10 border-emerald-600/20 text-emerald-900'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>@当前页 · {ctx.shortTitle}</span>
                    <button
                      type="button"
                      onClick={() => setCmdKContexts([])}
                      className="hover:opacity-100 opacity-70 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                launchChatStage(cmdKInput || '用中文总结当前 PR 的核心改动与潜在风险', cmdKContexts, false);
                setCmdKInput('');
              }}
              className="flex items-center gap-2.5 px-4 py-3.5"
            >
              <Sparkles className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-200' : 'text-zinc-800'}`} />
              <input
                ref={cmdKInputRef}
                type="text"
                value={cmdKInput}
                onChange={(e) => setCmdKInput(e.target.value)}
                placeholder={`直接针对当前网页向 ${currentSingleModel.name.split(' ')[0]} 提问...`}
                className={`w-full bg-transparent text-[15px] focus:outline-none select-text ${
                  isDark ? 'text-zinc-100 placeholder:text-zinc-500' : 'text-zinc-900 placeholder:text-zinc-400'
                }`}
              />
              <button
                type="submit"
                className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 cursor-pointer ${
                  isDark ? 'bg-zinc-100 text-zinc-950 hover:bg-white' : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                发送 ↵
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          COMPLETE SETTINGS CENTER MODAL
         ==================================================================== */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md animate-enter"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl h-[82vh] max-h-[680px] rounded-3xl border backdrop-blur-2xl flex flex-col sm:flex-row overflow-hidden ${glassSurface}`}
          >
            {/* Settings Sidebar */}
            <aside
              className={`w-full sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r p-4 flex sm:flex-col gap-1 overflow-x-auto ${
                isDark ? 'border-white/[0.07] bg-black/20' : 'border-zinc-900/[0.08] bg-zinc-900/[0.02]'
              }`}
            >
              <div className="hidden sm:flex items-center gap-2 px-2.5 pb-3 mb-1 border-b border-current/10">
                <Settings className="w-4 h-4 opacity-75" />
                <span className="text-xs font-semibold tracking-wide">Baseplate 设置</span>
              </div>
              {[
                { id: 'appearance', label: '外观与画布', icon: Sliders },
                { id: 'platforms', label: 'AI 平台与评审', icon: Cpu },
                { id: 'context', label: '@ 上下文引擎', icon: Shield },
                { id: 'newtab', label: '新标签页与搜索', icon: LayoutGrid },
                { id: 'shortcuts', label: '快捷键', icon: Keyboard },
                { id: 'data', label: '数据与备份', icon: Database },
              ].map((item) => {
                const Icon = item.icon;
                const active = settingsTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSettingsTab(item.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? isDark
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'bg-zinc-900 text-white'
                        : 'opacity-65 hover:opacity-100 hover:bg-current/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Settings Content */}
            <div className="flex-1 flex flex-col min-w-0">
              <div
                className={`flex items-center justify-between px-6 py-4 border-b ${
                  isDark ? 'border-white/[0.07]' : 'border-zinc-900/[0.08]'
                }`}
              >
                <h2 className="text-sm font-semibold">
                  {settingsTab === 'appearance' && '外观与画布'}
                  {settingsTab === 'platforms' && 'AI 平台与评审策略'}
                  {settingsTab === 'context' && '@ 浏览器上下文引擎'}
                  {settingsTab === 'newtab' && '新标签页与搜索引擎'}
                  {settingsTab === 'shortcuts' && '键盘快捷键'}
                  {settingsTab === 'data' && '配置导入导出与重置'}
                </h2>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-current/10 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-4">
                {/* ---------------- 1. APPEARANCE TAB ---------------- */}
                {settingsTab === 'appearance' && (
                  <>
                    <div
                      className={`rounded-xl border p-4 space-y-4 ${
                        isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold">界面主题</div>
                          <div className="text-[11px] opacity-55">暗曜深色与宣纸浅色实时切换</div>
                        </div>
                        <div className="flex gap-1.5">
                          {[
                            { id: 'obsidian', label: '暗曜' },
                            { id: 'alabaster', label: '宣纸' },
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setTheme(t.id)}
                              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                theme === t.id
                                  ? isDark
                                    ? 'bg-zinc-100 text-zinc-950'
                                    : 'bg-zinc-900 text-white'
                                  : 'bg-current/10 opacity-70'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">ASCII 动态波浪画布</div>
                          <div className="text-[11px] opacity-55">极低干扰的鼠标交互背景纹理</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.asciiWaveEnabled}
                          onChange={(e) => updateSetting('asciiWaveEnabled', e.target.checked)}
                          className="w-4 h-4 accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-4 pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">画布对比度</div>
                          <div className="text-[11px] opacity-55 font-mono-num">
                            {Math.round(settings.asciiIntensity * 100)}%
                          </div>
                        </div>
                        <input
                          type="range"
                          min="0.2"
                          max="1.2"
                          step="0.05"
                          value={settings.asciiIntensity}
                          onChange={(e) => updateSetting('asciiIntensity', Number(e.target.value))}
                          className="w-40 accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">聚焦时自动降噪</div>
                          <div className="text-[11px] opacity-55">输入或阅读回答时自动压暗背景画布</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.focusDimEnabled}
                          onChange={(e) => updateSetting('focusDimEnabled', e.target.checked)}
                          className="w-4 h-4 accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">24 小时制时钟</div>
                          <div className="text-[11px] opacity-55">同时应用于顶栏与极简专注态</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.clock24h}
                          onChange={(e) => updateSetting('clock24h', e.target.checked)}
                          className="w-4 h-4 accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">专注态显示秒数</div>
                          <div className="text-[11px] opacity-55">点击时间放大后展示轻柔等宽秒数</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.zenShowSeconds}
                          onChange={(e) => updateSetting('zenShowSeconds', e.target.checked)}
                          className="w-4 h-4 accent-amber-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* ---------------- 2. PLATFORMS TAB ---------------- */}
                {settingsTab === 'platforms' && (
                  <>
                    <div
                      className={`rounded-xl border p-4 space-y-4 ${
                        isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold">默认主力单平台 (高频)</div>
                          <div className="text-[11px] opacity-55">
                            日常问答默认直连此模型，在输入框按 Tab 可随时切换
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {SINGLE_MODELS.map((m, idx) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSingleModelIdx(idx)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                                singleModelIdx === idx
                                  ? isDark
                                    ? 'bg-zinc-100 text-zinc-950'
                                    : 'bg-zinc-900 text-white'
                                  : isDark
                                  ? 'bg-white/[0.05] text-zinc-400'
                                  : 'bg-zinc-900/[0.05] text-zinc-600'
                              }`}
                            >
                              {m.name.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">进阶 · 多平台对比默认组合</div>
                          <div className="text-[11px] opacity-55">
                            仅在主动点击「多平台对比」或按 Shift+Tab 时启用
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {MODEL_ENSEMBLES.map((ens, idx) => (
                            <button
                              key={ens.id}
                              type="button"
                              onClick={() => setEnsembleIdx(idx)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                                ensembleIdx === idx
                                  ? isDark
                                    ? 'bg-zinc-100 text-zinc-950'
                                    : 'bg-zinc-900 text-white'
                                  : isDark
                                  ? 'bg-white/[0.05] text-zinc-400'
                                  : 'bg-zinc-900/[0.05] text-zinc-600'
                              }`}
                            >
                              {ens.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-current/5">
                        <div>
                          <div className="text-xs font-semibold">进阶 · 交叉评审裁判模型 (Judge)</div>
                          <div className="text-[11px] opacity-55">
                            仅在双平台对比后，点击「⚡ 交叉评审」时调用
                          </div>
                        </div>
                        <select
                          value={settings.judgeModel}
                          onChange={(e) => updateSetting('judgeModel', e.target.value)}
                          className={`px-2.5 py-1 rounded-lg text-xs border focus:outline-none ${
                            isDark ? 'bg-zinc-900 border-white/15' : 'bg-white border-zinc-900/15'
                          }`}
                        >
                          {SINGLE_MODELS.map((m) => (
                            <option key={m.id} value={m.name}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-3 border-t border-current/5">
                        <div className="text-xs font-semibold mb-1.5">评审 System Prompt</div>
                        <textarea
                          rows={2}
                          value={settings.judgePrompt}
                          onChange={(e) => updateSetting('judgePrompt', e.target.value)}
                          className="w-full rounded-xl bg-black/20 border border-current/10 p-2.5 text-xs focus:outline-none select-text"
                        />
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-4 space-y-2.5 ${
                        isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold">已接入的 7 大 AI 平台</span>
                        <button
                          type="button"
                          onClick={() => showToast('已完成 7 大平台选择器与登录态自检')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-current/10 hover:bg-current/15 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> 检测连通性
                        </button>
                      </div>
                      {platforms.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between py-2 border-t border-current/5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                            <span className="font-medium">{p.name}</span>
                            <span className="text-[11px] opacity-45 font-mono-num">{p.url}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={() =>
                              setPlatforms((prev) =>
                                prev.map((item) =>
                                  item.id === p.id ? { ...item, enabled: !item.enabled } : item
                                )
                              )
                            }
                            className="w-4 h-4 accent-amber-400 cursor-pointer"
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* ---------------- 3. CONTEXT ENGINE TAB ---------------- */}
                {settingsTab === 'context' && (
                  <div
                    className={`rounded-xl border p-4 space-y-4 ${
                      isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold">全局 ⌘K 自动挂载 @当前页</div>
                        <div className="text-[11px] opacity-55">在普通网页唤起命令栏时默认带入当前正文</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.autoAttachCurrentPage}
                        onChange={(e) => updateSetting('autoAttachCurrentPage', e.target.checked)}
                        className="w-4 h-4 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 pt-3 border-t border-current/5">
                      <div>
                        <div className="text-xs font-semibold">单页正文提取上限</div>
                        <div className="text-[11px] opacity-55 font-mono-num">
                          {settings.maxExtractChars.toLocaleString()} 字符
                        </div>
                      </div>
                      <input
                        type="range"
                        min="4000"
                        max="32000"
                        step="2000"
                        value={settings.maxExtractChars}
                        onChange={(e) => updateSetting('maxExtractChars', Number(e.target.value))}
                        className="w-40 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-current/5">
                      <div>
                        <div className="text-xs font-semibold">Readability 正文净化</div>
                        <div className="text-[11px] opacity-55">自动剔除导航栏、页脚与广告，保留代码块</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.stripNoiseDom}
                        onChange={(e) => updateSetting('stripNoiseDom', e.target.checked)}
                        className="w-4 h-4 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="pt-3 border-t border-current/5">
                      <div className="text-xs font-semibold mb-1.5">隐私排除域名（禁止提取正文）</div>
                      <input
                        type="text"
                        value={settings.excludedDomains}
                        onChange={(e) => updateSetting('excludedDomains', e.target.value)}
                        className="w-full rounded-xl bg-black/20 border border-current/10 px-3 py-2 text-xs font-mono focus:outline-none select-text"
                      />
                    </div>
                  </div>
                )}

                {/* ---------------- 4. NEWTAB & SEARCH TAB ---------------- */}
                {settingsTab === 'newtab' && (
                  <div
                    className={`rounded-xl border p-4 space-y-4 ${
                      isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">默认网页搜索引擎</div>
                        <div className="text-[11px] opacity-55">短关键词搜索时默认跳转的搜索引擎</div>
                      </div>
                      <div className="flex gap-1.5">
                        {SEARCH_ENGINES.map((eng) => (
                          <button
                            key={eng.id}
                            type="button"
                            onClick={() => updateSetting('searchEngine', eng.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                              settings.searchEngine === eng.id
                                ? isDark
                                  ? 'bg-zinc-100 text-zinc-950'
                                  : 'bg-zinc-900 text-white'
                                : 'bg-current/10 opacity-70'
                            }`}
                          >
                            {eng.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-current/5">
                      <div>
                        <div className="text-xs font-semibold">显示底部动态记忆带 (AmbientDock)</div>
                        <div className="text-[11px] opacity-55">展示最近 AI 会话、活跃标签组与置顶站点</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.showAmbientDock}
                        onChange={(e) => updateSetting('showAmbientDock', e.target.checked)}
                        className="w-4 h-4 accent-amber-400 cursor-pointer"
                      />
                    </div>

                    <div className="pt-3 border-t border-current/5 space-y-2.5">
                      <div className="text-xs font-semibold">管理置顶站点</div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newSiteName}
                          onChange={(e) => setNewSiteName(e.target.value)}
                          placeholder="站点名称"
                          className="w-1/3 rounded-lg bg-black/20 border border-current/10 px-2.5 py-1.5 text-xs focus:outline-none select-text"
                        />
                        <input
                          type="text"
                          value={newSiteUrl}
                          onChange={(e) => setNewSiteUrl(e.target.value)}
                          placeholder="https://example.com"
                          className="flex-1 rounded-lg bg-black/20 border border-current/10 px-2.5 py-1.5 text-xs focus:outline-none select-text"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newSiteName.trim() || !newSiteUrl.trim()) return;
                            const cleanUrl = newSiteUrl.startsWith('http')
                              ? newSiteUrl
                              : `https://${newSiteUrl}`;
                            setPinnedSites((prev) => [
                              ...prev,
                              {
                                id: String(Date.now()),
                                name: newSiteName.trim(),
                                url: cleanUrl,
                                keywords: [newSiteName.trim().toLowerCase()],
                                mono: newSiteName.trim().slice(0, 2).toUpperCase(),
                              },
                            ]);
                            setNewSiteName('');
                            setNewSiteUrl('');
                            showToast('已添加置顶站点');
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs bg-current/15 hover:bg-current/25 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> 添加
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {pinnedSites.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-current/5 text-xs"
                          >
                            <span className="truncate">{s.name}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setPinnedSites((prev) => prev.filter((item) => item.id !== s.id))
                              }
                              className="opacity-50 hover:opacity-100 text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------------- 5. SHORTCUTS TAB ---------------- */}
                {settingsTab === 'shortcuts' && (
                  <div
                    className={`rounded-xl border divide-y ${
                      isDark
                        ? 'border-white/[0.07] divide-white/[0.06] bg-white/[0.02]'
                        : 'border-zinc-900/[0.08] divide-zinc-900/[0.06] bg-white/50'
                    }`}
                  >
                    {[
                      { action: '任意网页唤起全局命令栏', desc: '自动挂载 @当前页 上下文胶囊，直连主力单模型', keys: ['⌘', 'K'] },
                      { action: '挂载浏览器上下文联想', desc: '在输入框中搜索已开标签页、标签组与剪贴板', keys: ['@'] },
                      { action: '循环切换主力单模型', desc: '在 Claude、DeepSeek、ChatGPT、Kimi 间秒切', keys: ['Tab'] },
                      { action: '搜索意图一键改问 AI', desc: '输入短词触发网页搜索时，强制交给主力 AI 回答', keys: ['⇧', '↵'] },
                      { action: '按需开启 / 退出多平台对比', desc: '少数需要横向对比时，临时展开双平台协同', keys: ['⇧', 'Tab'] },
                      { action: '进入 / 退出极简专注态', desc: '点击顶部时钟区域，全屏仅留超大时钟与搜索框', keys: ['Click Clock'] },
                      { action: '打开 Baseplate 设置中心', desc: '快速调整外观、搜索引擎、单模型与上下文策略', keys: ['⌘', ','] },
                      { action: '逐层收起浮层或返回首页', desc: '依次关闭弹窗、抽屉、对话页或专注态', keys: ['Esc'] },
                    ].map((s) => (
                      <div key={s.action} className="flex items-center justify-between gap-4 px-4 py-3">
                        <div>
                          <div className="text-xs font-medium">{s.action}</div>
                          <div className="text-[11px] opacity-55">{s.desc}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {s.keys.map((k) => (
                            <kbd
                              key={k}
                              className="px-2 py-0.5 rounded-md bg-current/10 font-mono-num text-[11px]"
                            >
                              {k}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* ---------------- 6. DATA & BACKUP TAB ---------------- */}
                {settingsTab === 'data' && (
                  <div
                    className={`rounded-xl border p-4 space-y-4 ${
                      isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-zinc-900/[0.08] bg-white/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold">导出完整配置 JSON</div>
                        <div className="text-[11px] opacity-55">包含外观、平台开关、模型偏好与置顶站点</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const payload = JSON.stringify({ theme, settings, pinnedSites }, null, 2);
                          navigator.clipboard?.writeText(payload);
                          showToast('配置 JSON 已复制到剪贴板');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-current/10 hover:bg-current/20 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> 复制配置 JSON
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-current/5">
                      <div>
                        <div className="text-xs font-semibold text-rose-400">恢复出厂默认设置</div>
                        <div className="text-[11px] opacity-55">将全部外观、搜索引擎与上下文配置重置为初始值</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSettings(DEFAULT_SETTINGS);
                          setPinnedSites(INITIAL_PINNED_SITES);
                          setPlatforms(ALL_PLATFORMS);
                          setSingleModelIdx(0);
                          setCompareMode(false);
                          showToast('已恢复所有默认设置');
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        立即重置
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          FLOATING TOAST NOTIFICATION
         ==================================================================== */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[60] flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium backdrop-blur-2xl animate-enter ${glassSurface}`}
        >
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}