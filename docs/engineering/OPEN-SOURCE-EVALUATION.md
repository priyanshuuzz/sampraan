# Open-Source Evaluation — AI & Web3 Components

Scope: choose components for SAMPRAAN's AI intelligence layer without adding infrastructure the platform cannot operate. Licenses below were read from the official repositories on **27 November 2026**; anything unverified is labelled as such and must not be adopted on the strength of this table alone.

## 1. Verified licenses

| Project | License | Verified source | Self-hostable |
| --- | --- | --- | --- |
| LangGraph | MIT | `langchain-ai/langgraph/LICENSE` | yes |
| LangChain | MIT | `langchain-ai/langchain/LICENSE` | yes |
| Haystack (deepset) | Apache-2.0 | `deepset-ai/haystack` (repo license field) | yes |
| Ollama | MIT | `ollama/ollama/LICENSE` | yes |
| vLLM | Apache-2.0 | `vllm-project/vllm/LICENSE` | yes (GPU) |
| llama.cpp | MIT | `ggml-org/llama.cpp/LICENSE` | yes (CPU/edge) |
| Qdrant | Apache-2.0 | `qdrant/qdrant/LICENSE` | yes |
| pgvector | PostgreSQL License | `pgvector/pgvector/LICENSE` | yes (Postgres extension) |
| Milvus | Apache-2.0 | `milvus-io/milvus` | yes (cluster-shaped) |
| Weaviate | **BSD-3 + enterprise `wl/`** (open-core) | `weaviate/weaviate/LICENSE` | partially — enterprise features need a key |
| Apache Tika | Apache-2.0 | `tika.apache.org/license.html` | yes (JVM) |
| Tesseract | Apache-2.0 | `tesseract-ocr/tesseract/LICENSE` | yes |
| Unstructured | Apache-2.0 (OSS core) | `Unstructured-IO/unstructured/LICENSE.md` | yes; hosted/enterprise adds terms |
| OCRmyPDF | **MPL-2.0** (file-level copyleft) | `ocrmypdf/OCRmyPDF` README | yes |
| Model Context Protocol spec | MIT → Apache-2.0 transition | `modelcontextprotocol/modelcontextprotocol/LICENSE` | n/a (spec) |

Unverified in this pass (do not cite as cleared): Pydantic AI, CrewAI, LlamaIndex, Hugging Face Transformers, SGLang. Their repository badges report MIT/Apache-2.0, but each needs its own check before becoming a dependency.

## 2. Decisions

### Agent orchestration — **no framework installed**
LangGraph (MIT) is the strongest candidate for stateful, checkpointed workflows and LangGraph.js exists for this stack. It is **not** a dependency today: the implemented provenance path is a fixed, testable pipeline (facts → optional rephrase → grounding validation). A framework would add a dependency without removing a checkpoint or a validation step. Revisit when multi-step agents with resumable state are actually built (e.g. compliance evidence packs), and evaluate LangGraph.js against this repo's TypeScript conventions first.

Haystack (Apache-2.0) and Pydantic AI are Python-only; SAMPRAAN's API is Node/TypeScript. Running a second runtime for orchestration would add a deployment surface without a proven need.

### Inference — **Ollama (dev) + OpenAI-compatible (serving)**
Both adapters are implemented (`server/modules/ai/providers.ts`). Ollama (MIT) is the developer default on loopback; vLLM (Apache-2.0) or `llama.cpp`'s server (MIT) sit behind the OpenAI-compatible adapter for production. No model weights, no GPU sizing claims: nothing was benchmarked here because no inference runtime is installed in this environment.

### Vector search — **deferred; MySQL first**
MySQL remains the system of record and has no native vector index. Options in order of cost:
1. MySQL `FULLTEXT` + deterministic keyword retrieval (no new infrastructure, authorize-before-retrieve already possible);
2. Qdrant (Apache-2.0, single binary) once embeddings are justified;
3. pgvector/Milvus rejected for now: pgvector needs a second database engine, Milvus is cluster-shaped.

Weaviate is open-core — its `wl/` directory is commercial-only — so it is not "open source" in the same sense as Qdrant and would need a licensing review before use.

### Document intelligence — **designed, not installed**
Tesseract (Apache-2.0) + OCRmyPDF (MPL-2.0) in a sandboxed worker is the recommended path for scanned PDFs; Tika (Apache-2.0) if JVM is acceptable for format breadth; Unstructured (Apache-2.0) for layout-aware parsing. OCRmyPDF's MPL-2.0 is file-level copyleft: modifications to OCRmyPDF itself must be published, which is acceptable if it is invoked as an unmodified binary. None of this runs yet; enabling it is a deliberate deployment step, not a default.

### Agent connectivity — **internal tool gateway now; MCP later**
The implemented `invokeAgentTool` gateway is the authorization boundary (permission, risk, timeout, approval, strict input schema, audit). Exposing the same read-only tools over MCP is viable later — the spec is MIT/Apache-2.0 — but MCP servers must consume the same gateway, never bypass it.

### Web3 — **unchanged**
Besu/QBFT, Solidity contracts, DID, maker-checker and the event indexer stay as they are. No second chain, no token, no on-chain AI output. AI explanations are off-chain, evidence-linked annotations.

## 3. What this pass actually added

| Added | Runtime cost | Why |
| --- | --- | --- |
| Provider adapters (HTTP only) | none | interchangeable local/self-hosted/external models |
| AI gateway + audit | none | one place decides the provider; every call audited |
| Tool gateway + allowlist | none | agents get read-only, permission-checked tools |
| Provenance intelligence (deterministic + optional model) | none | ships value with no model installed |

No new npm dependency, no database table, no container, no Python runtime, no vector store was introduced. That is intentional: the platform must run on a laptop and in a single-node deployment before it runs on a cluster.
