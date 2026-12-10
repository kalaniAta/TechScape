"""
TechScape Phase 6: LangGraph AI Research Agent
==============================================
Stateful 3-node LangGraph workflow (plan_tools -> execute_tools -> synthesize_report)
that answers natural-language labour market questions using controlled SQLite tools
and produces evidence-supported Markdown reports with explicit citations.
"""

import json
import os
import urllib.request
import uuid
from typing import Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from python.ai.agent_tools import CONTROLLED_TOOL_REGISTRY
from python.config import get_llm_settings
from python.ingestion.schemas import VALID_CAREER_CATEGORIES

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FINDINGS_DIR = os.path.join(PROJECT_ROOT, "outputs", "findings")


class ResearchState(TypedDict):
    query: str
    dataset_tier: str
    planned_tools: List[Dict[str, Any]]
    tool_results: List[Dict[str, Any]]
    tools_called: List[str]
    citations: List[Dict[str, Any]]
    answer_markdown: str
    mode: str


def _detect_career_category(query_lower: str) -> Optional[str]:
    aliases = {
        "software engineering": "Software Engineering",
        "software": "Software Engineering",
        "data & ai": "Data & AI / ML",
        "data science": "Data & AI / ML",
        "machine learning": "Data & AI / ML",
        "ai / ml": "Data & AI / ML",
        "cloud": "Cloud & DevOps",
        "devops": "Cloud & DevOps",
        "qa": "QA & Test Automation",
        "testing": "QA & Test Automation",
        "cyber": "Cyber Security",
        "security": "Cyber Security",
        "infrastructure": "IT Systems & Infrastructure",
        "business analysis": "Management & Business Analysis",
        "ui/ux": "UI/UX & Product Design",
    }
    for cat in VALID_CAREER_CATEGORIES:
        if cat.lower() in query_lower:
            return cat
    for kw, cat in aliases.items():
        if kw in query_lower:
            return cat
    return None


def _plan_tools_node(state: ResearchState) -> Dict[str, Any]:
    q_low = state["query"].lower()
    tier = state["dataset_tier"]
    cat = _detect_career_category(q_low)
    planned: List[Dict[str, Any]] = []

    if any(k in q_low for k in ("skill", "tech", "language", "framework", "stack")):
        planned.append(
            {
                "name": "query_top_skills",
                "args": {"dataset_tier": tier, "career_category": cat, "limit": 10},
            }
        )
    if any(k in q_low for k in ("co-occur", "cooccur", "stack", "together", "pair")):
        planned.append(
            {
                "name": "query_skill_cooccurrence",
                "args": {
                    "dataset_tier": tier,
                    "career_category": cat,
                    "min_pair_count": 2,
                    "limit": 10,
                },
            }
        )
    if any(k in q_low for k in ("emerg", "rising", "new", "live", "growing")):
        planned.append(
            {
                "name": "query_emerging_tech",
                "args": {
                    "baseline_tier": "empirical_baseline",
                    "comparison_tier": "live_feed",
                    "min_mentions": 2,
                    "limit": 10,
                },
            }
        )
    if any(k in q_low for k in ("role", "career", "salary", "lkr", "experience", "seniority", "work mode")):
        planned.append(
            {
                "name": "query_role_trends",
                "args": {"dataset_tier": tier},
            }
        )
    if any(k in q_low for k in ("time", "trend", "month", "over time", "history", "version")):
        planned.append(
            {
                "name": "query_time_trends",
                "args": {"dataset_tier": tier, "granularity": "month"},
            }
        )
    if any(k in q_low for k in ("macro", "unemployment", "export", "cbsl", "dcs", "economy")):
        planned.append({"name": "query_macro_indicators", "args": {}})

    is_broad_market = any(
        k in q_low
        for k in ("labour", "labor", "market", "sri lanka", "industry", "overview", "summary", "state", "it ")
    )

    if not planned and cat is None and not is_broad_market:
        return {"planned_tools": []}

    if not planned:
        planned = [
            {
                "name": "query_top_skills",
                "args": {"dataset_tier": tier, "career_category": cat, "limit": 10},
            },
            {"name": "query_role_trends", "args": {"dataset_tier": tier}},
            {"name": "query_macro_indicators", "args": {}},
        ]

    # Always include a lightweight job count check for sample-size citation
    planned.append(
        {
            "name": "query_jobs_summary",
            "args": {"dataset_tier": tier, "career_category": cat, "limit": 5},
        }
    )
    return {"planned_tools": planned}


def _synthesize_deterministic(state: ResearchState) -> str:
    if not state["tool_results"]:
        q_low = state["query"].strip().lower()
        if any(g in q_low for g in ("hi", "hello", "hey", "how are you", "good morning", "good evening")):
            return (
                "Hello! I am the **TechScape AI Research Agent**.\n\n"
                "Ask me about the Sri Lankan IT labour market—for example:\n"
                "- *What are the top skills and co-occurring stacks in Software Engineering?*\n"
                "- *Show role experience and LKR salary trends*\n"
                "- *What emerging technologies are appearing in the live feed?*"
            )
        return (
            f"No supported TechScape labour-market topic was detected for: **\"{state['query']}\"**.\n\n"
            "Try asking about **skills**, **co-occurring stacks**, **emerging technologies**, "
            "**LKR salaries**, **experience/seniority**, **career tracks**, or **macro indicators**."
        )

    lines = [
        f"### TechScape Research Report (`{state['dataset_tier']}`)",
        f"**Query:** {state['query']}",
        "",
    ]
    for res in state["tool_results"]:
        tname = res.get("tool")
        if tname == "query_jobs_summary":
            lines.append(
                f"- **Matching Postings (`{res['dataset_tier']}`):** {res['total_matching_jobs']} jobs"
            )
        elif tname == "query_top_skills":
            top_items = res.get("items", [])[:8]
            if top_items:
                formatted = ", ".join(f"{i['skill_name']} ({i['job_count']})" for i in top_items)
                lines.append(f"- **Top Skills:** {formatted}")
            else:
                lines.append("- **Top Skills:** No matching skill records found.")
        elif tname == "query_skill_cooccurrence":
            pairs = res.get("pairs", [])[:6]
            if pairs:
                formatted = "; ".join(
                    f"{p['skill_a']} + {p['skill_b']} ({p['pair_count']} jobs, J={p['jaccard_similarity']})"
                    for p in pairs
                )
                lines.append(f"- **Co-Occurring Stacks:** {formatted}")
            else:
                lines.append("- **Co-Occurring Stacks:** No pairs met the minimum threshold.")
        elif tname == "query_emerging_tech":
            if res.get("sample_size_warning"):
                lines.append(f"- **Sample Caveat:** {res['sample_size_warning']}")
            em = [i for i in res.get("items", []) if i["status"] == "emerging"][:6]
            if em:
                formatted = ", ".join(f"{i['skill_name']} (+{i['delta_pct']}%)" for i in em)
                lines.append(f"- **Emerging Technologies:** {formatted}")
        elif tname == "query_role_trends":
            roles = res.get("roles", [])[:5]
            if roles:
                lines.append("- **Role & Experience Summary:**")
                for r in roles:
                    lines.append(
                        f"  - *{r['career_category']}*: {r['total_postings']} postings, "
                        f"avg min exp {r['avg_experience_min'] or 'N/A'} yrs, "
                        f"median LKR {r['median_lkr_salary'] or 'N/A'}"
                    )
        elif tname == "query_time_trends":
            periods = res.get("periods", [])
            if periods:
                formatted = ", ".join(f"{p['period']}: {p['total_postings']}" for p in periods[-6:])
                lines.append(f"- **Time Demand:** {formatted}")
        elif tname == "query_macro_indicators":
            lines.append(f"- **Macroeconomic Indicators Retrieved:** {res.get('count', 0)} records")

    return "\n".join(lines)


def _try_llm_synthesis(state: ResearchState) -> Optional[str]:
    settings = get_llm_settings()
    if not settings.is_live_enabled:
        return None
    prompt = (
        "You are TechScape AI, an empirical Sri Lankan IT labour market analyst. "
        "Write a concise, evidence-supported Markdown answer to the user's question using ONLY "
        "the JSON tool outputs below. Never invent numbers.\n\n"
        f"Question: {state['query']}\n"
        f"Dataset Tier: {state['dataset_tier']}\n"
        f"Tool Results: {json.dumps(state['tool_results'], default=str)[:4000]}"
    )
    try:
        if settings.provider == "gemini":
            url = f"{settings.endpoint.rstrip('/')}/{settings.model}:generateContent?key={settings.api_key}"
            body = json.dumps(
                {
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.1},
                }
            ).encode("utf-8")
            req = urllib.request.Request(
                url, data=body, headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return data["candidates"][0]["content"]["parts"][0]["text"]

        body = json.dumps(
            {
                "model": settings.model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.1,
            }
        ).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        if settings.api_key:
            headers["Authorization"] = f"Bearer {settings.api_key}"
        req = urllib.request.Request(settings.endpoint, data=body, headers=headers)
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data["choices"][0]["message"]["content"]
    except Exception as exc:
        print(f"[WARN] LLM synthesis failed ({settings.provider}), falling back to deterministic: {exc}")
        return None


def build_research_graph(session: Session):
    """Compiles the LangGraph StateGraph bound to a SQLAlchemy Session."""

    def execute_tools_node(state: ResearchState) -> Dict[str, Any]:
        results: List[Dict[str, Any]] = []
        called: List[str] = []
        citations: List[Dict[str, Any]] = []
        for call in state["planned_tools"]:
            name = call["name"]
            fn = CONTROLLED_TOOL_REGISTRY.get(name)
            if fn is None:
                continue
            out = fn(session, **call.get("args", {}))
            results.append(out)
            called.append(name)
            if name == "query_jobs_summary":
                citations.append(
                    {
                        "dataset_tier": out.get("dataset_tier"),
                        "sample_size": out.get("total_matching_jobs"),
                        "source": "data/techscape.db",
                    }
                )
        return {"tool_results": results, "tools_called": called, "citations": citations}

    def synthesize_report_node(state: ResearchState) -> Dict[str, Any]:
        llm_md = _try_llm_synthesis(state)
        if llm_md:
            return {"answer_markdown": llm_md, "mode": "llm"}
        return {"answer_markdown": _synthesize_deterministic(state), "mode": "deterministic"}

    graph = StateGraph(ResearchState)
    graph.add_node("plan_tools", _plan_tools_node)
    graph.add_node("execute_tools", execute_tools_node)
    graph.add_node("synthesize_report", synthesize_report_node)

    graph.add_edge(START, "plan_tools")
    graph.add_edge("plan_tools", "execute_tools")
    graph.add_edge("execute_tools", "synthesize_report")
    graph.add_edge("synthesize_report", END)
    return graph.compile()


def run_research_query(
    session: Session,
    query: str,
    dataset_tier: str = "all",
    save_report: bool = False,
) -> Dict[str, Any]:
    """Executes the LangGraph research agent and optionally saves a Markdown report."""
    app_graph = build_research_graph(session)
    final_state = app_graph.invoke(
        {
            "query": query,
            "dataset_tier": dataset_tier,
            "planned_tools": [],
            "tool_results": [],
            "tools_called": [],
            "citations": [],
            "answer_markdown": "",
            "mode": "deterministic",
        }
    )

    report_path: Optional[str] = None
    if save_report:
        os.makedirs(FINDINGS_DIR, exist_ok=True)
        fname = f"agent_report_{uuid.uuid4().hex[:8]}.md"
        report_path = os.path.join(FINDINGS_DIR, fname)
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(final_state["answer_markdown"] + "\n")

    return {
        "query": final_state["query"],
        "dataset_tier": final_state["dataset_tier"],
        "answer_markdown": final_state["answer_markdown"],
        "tools_called": final_state["tools_called"],
        "citations": final_state["citations"],
        "mode": final_state["mode"],
        "report_path": report_path,
    }
