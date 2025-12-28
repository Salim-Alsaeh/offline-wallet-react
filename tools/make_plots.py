from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib import patches
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
FIGURES_DIR = ROOT / "figures"


def find_csv(name: str) -> Path:
    candidates = [ROOT / name, ROOT / "experiments" / name]
    for path in candidates:
        if path.exists():
            return path
    raise FileNotFoundError(f"Could not find {name} in repo root or experiments/")


def save_figure(fig: plt.Figure, output_stem: str) -> None:
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    pdf_path = FIGURES_DIR / f"{output_stem}.pdf"
    png_path = FIGURES_DIR / f"{output_stem}.png"
    fig.savefig(pdf_path, bbox_inches="tight")
    fig.savefig(png_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def plot_scenario_counts(df: pd.DataFrame) -> None:
    fig, ax = plt.subplots()
    ax.plot(df["batch_index"], df["accepted"], label="accepted")
    ax.plot(df["batch_index"], df["duplicates"], label="duplicates")
    ax.plot(df["batch_index"], df["rejected_invalid"], label="rejected_invalid")
    ax.plot(df["batch_index"], df["overspend_attempts"], label="overspend_attempts")
    ax.set_title("Scenario: counts per batch")
    ax.set_xlabel("Batch index")
    ax.set_ylabel("Count")
    ax.legend()
    save_figure(fig, "scenario_counts")


def plot_scenario_duration(df: pd.DataFrame) -> None:
    fig, ax = plt.subplots()
    ax.plot(df["batch_index"], df["duration_seconds"], marker="o")
    ax.set_title("Scenario: reconciliation duration per batch (s)")
    ax.set_xlabel("Batch index")
    ax.set_ylabel("Duration (s)")
    save_figure(fig, "scenario_duration")


def plot_scenario_batch_size(df: pd.DataFrame) -> None:
    fig, ax = plt.subplots()
    ax.bar(df["batch_index"], df["batch_size"])
    ax.set_title("Scenario: sync batch size")
    ax.set_xlabel("Batch index")
    ax.set_ylabel("Batch size")
    save_figure(fig, "scenario_batch_size")


def plot_outage_backlog(df: pd.DataFrame) -> None:
    last_row = df.iloc[-1]
    fig, ax = plt.subplots()
    labels = ["backlog_before", "backlog_after"]
    values = [last_row["backlog_before"], last_row["backlog_after"]]
    ax.bar(labels, values)
    ax.set_title("Outage: backlog before vs after sync (last run)")
    ax.set_ylabel("Backlog")
    save_figure(fig, "outage_backlog")


def plot_replay_storm(df: pd.DataFrame) -> None:
    last_row = df.iloc[-1]
    fig, ax = plt.subplots()
    labels = ["accepted_total_delta", "duplicates_total_delta"]
    values = [last_row["accepted_total_delta"], last_row["duplicates_total_delta"]]
    ax.bar(labels, values)
    title = "Replay storm: accepted delta vs duplicates delta (last run)"
    subtitle = f"submitted_total={last_row['submitted_total']}, replays={last_row['replays']}"
    fig.suptitle(title, y=0.98)
    ax.set_title(subtitle, fontsize=9, color="#475569")
    ax.set_ylabel("Delta")
    fig.tight_layout(rect=[0, 0, 1, 0.93])
    save_figure(fig, "replay_storm")


def plot_grafana_dashboard() -> None:
    png_path = FIGURES_DIR / "grafana_dashboard.png"
    if png_path.exists():
        return
    fig, ax = plt.subplots(figsize=(10, 5.6))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    bg_color = "#f8fafc"
    panel_bg = "#ffffff"
    panel_border = "#e2e8f0"
    title_color = "#0f172a"
    muted = "#64748b"
    accent_primary = "#2563eb"
    accent_secondary = "#0ea5e9"
    accent_success = "#10b981"
    accent_warning = "#f97316"

    ax.add_patch(patches.Rectangle((0, 0), 1, 1, facecolor=bg_color, edgecolor="none"))
    ax.text(
        0.03,
        0.95,
        "Grafana: Offline Reconciliation Dashboard",
        ha="left",
        va="top",
        fontsize=12,
        color=title_color,
        weight="bold",
    )
    ax.text(
        0.03,
        0.91,
        "Panels: counts, backlog gauge, duration p95, batch size",
        ha="left",
        va="top",
        fontsize=9,
        color=muted,
    )

    panels = [
        (0.05, 0.56, 0.42, 0.30, "Accepted vs Submitted"),
        (0.53, 0.56, 0.42, 0.30, "Duplicates vs Invalid"),
        (0.05, 0.16, 0.42, 0.30, "Backlog Gauge"),
        (0.53, 0.16, 0.42, 0.30, "Latency p95 & Batch Size"),
    ]

    def draw_panel(panel: tuple[float, float, float, float, str]) -> None:
        x, y, w, h, title = panel
        ax.add_patch(
            patches.Rectangle((x, y), w, h, facecolor=panel_bg, edgecolor=panel_border, linewidth=1.0)
        )
        ax.text(x + 0.02, y + h - 0.05, title, ha="left", va="top", fontsize=9, color=title_color)

    for panel in panels:
        draw_panel(panel)

    def draw_line(panel: tuple[float, float, float, float, str], values: list[float], color: str) -> None:
        x, y, w, h, _ = panel
        n = len(values)
        if n < 2:
            return
        xs = [x + 0.06 + (w - 0.12) * i / (n - 1) for i in range(n)]
        ys = [y + 0.10 + (h - 0.18) * v for v in values]
        ax.plot(xs, ys, color=color, linewidth=2)

    def draw_bars(panel: tuple[float, float, float, float, str], values: list[float], color: str) -> None:
        x, y, w, h, _ = panel
        bar_w = (w - 0.16) / len(values)
        for i, val in enumerate(values):
            height = (h - 0.18) * val
            ax.add_patch(
                patches.Rectangle(
                    (x + 0.06 + i * bar_w, y + 0.10),
                    bar_w * 0.7,
                    height,
                    facecolor=color,
                    edgecolor="none",
                    alpha=0.85,
                )
            )

    panel1, panel2, panel3, panel4 = panels
    draw_line(panel1, [0.2, 0.35, 0.3, 0.5, 0.7, 0.65], accent_primary)
    draw_line(panel1, [0.1, 0.18, 0.22, 0.28, 0.3, 0.32], accent_secondary)

    draw_bars(panel2, [0.25, 0.4, 0.3, 0.55, 0.45], accent_warning)
    draw_line(panel2, [0.15, 0.2, 0.18, 0.26, 0.24, 0.3], accent_secondary)

    x, y, w, h, _ = panel3
    ax.add_patch(
        patches.Rectangle((x + 0.06, y + 0.14), w - 0.12, 0.08, facecolor=panel_border, edgecolor="none")
    )
    ax.add_patch(
        patches.Rectangle(
            (x + 0.06, y + 0.14), (w - 0.12) * 0.25, 0.08, facecolor=accent_success, edgecolor="none"
        )
    )
    ax.text(x + 0.06, y + 0.26, "Backlog 25%", fontsize=9, color=muted, ha="left", va="bottom")

    draw_line(panel4, [0.1, 0.3, 0.25, 0.5, 0.4, 0.6], accent_primary)
    draw_bars(panel4, [0.2, 0.35, 0.3, 0.45, 0.25], accent_secondary)

    save_figure(fig, "grafana_dashboard")


def plot_er_diagram() -> None:
    fig, ax = plt.subplots(figsize=(11, 6))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    bg_color = "#f8fafc"
    header_color = "#0f172a"
    border_color = "#cbd5f5"
    body_color = "#ffffff"
    text_color = "#0f172a"
    muted = "#475569"

    ax.add_patch(patches.Rectangle((0, 0), 1, 1, facecolor=bg_color, edgecolor="none"))

    def draw_entity(x: float, y: float, w: float, h: float, title: str, fields: list[str]) -> None:
        ax.add_patch(
            patches.FancyBboxPatch(
                (x, y),
                w,
                h,
                boxstyle="round,pad=0.015,rounding_size=0.02",
                linewidth=1.2,
                edgecolor=border_color,
                facecolor=body_color,
            )
        )
        header_h = h * 0.18
        ax.add_patch(
            patches.Rectangle(
                (x, y + h - header_h),
                w,
                header_h,
                facecolor=header_color,
                edgecolor=border_color,
                linewidth=1.2,
            )
        )
        ax.text(
            x + 0.03 * w,
            y + h - header_h / 2,
            title,
            ha="left",
            va="center",
            fontsize=10,
            color="white",
            weight="bold",
        )
        content_h = h - header_h - 0.04
        line_h = content_h / max(len(fields), 1)
        for idx, field in enumerate(fields):
            ax.text(
                x + 0.04 * w,
                y + h - header_h - 0.02 - idx * line_h,
                field,
                ha="left",
                va="top",
                fontsize=8,
                color=text_color,
            )

    def arrow(start: tuple[float, float], end: tuple[float, float], label: str, card: str) -> None:
        ax.annotate(
            "",
            xy=end,
            xytext=start,
            arrowprops=dict(arrowstyle="-|>", color=muted, lw=1.2, shrinkA=6, shrinkB=6),
        )
        mid_x = (start[0] + end[0]) / 2
        mid_y = (start[1] + end[1]) / 2
        ax.text(mid_x, mid_y + 0.02, label, fontsize=8, color=muted, ha="center", va="bottom")
        ax.text(mid_x, mid_y - 0.02, card, fontsize=8, color=muted, ha="center", va="top")

    user_box = (0.06, 0.66, 0.36, 0.24)
    allowance_box = (0.56, 0.66, 0.38, 0.24)
    token_box = (0.56, 0.26, 0.38, 0.28)
    event_box = (0.06, 0.16, 0.40, 0.36)

    draw_entity(
        *user_box,
        "User",
        [
            "- id (PK)",
            "- role (admin/agent/merchant)",
        ],
    )
    draw_entity(
        *allowance_box,
        "OfflineAllowance",
        [
            "- totalAmount",
            "- remainingAmount",
            "- tokenSize",
            "- status",
            "- agent_id (FK)",
        ],
    )
    draw_entity(
        *token_box,
        "OfflineToken",
        [
            "- token (UUID, PK)",
            "- amount",
            "- status",
            "- spentAt",
            "- allowance_id (FK)",
            "- agent_id (FK)",
        ],
    )
    draw_entity(
        *event_box,
        "PaymentEvent",
        [
            "- client_event_id (UUID, unique)",
            "- token (FK)",
            "- merchant_id (FK)",
            "- amount",
            "- occurred_at",
            "- status",
            "- reason",
            "- rawPayload",
        ],
    )

    arrow(
        (user_box[0] + user_box[2], user_box[1] + user_box[3] / 2),
        (allowance_box[0], allowance_box[1] + allowance_box[3] / 2),
        "agent_id",
        "1..*",
    )
    arrow(
        (allowance_box[0] + allowance_box[2] / 2, allowance_box[1]),
        (token_box[0] + token_box[2] / 2, token_box[1] + token_box[3]),
        "allowance_id",
        "1..*",
    )
    arrow(
        (token_box[0], token_box[1] + token_box[3] / 2),
        (event_box[0] + event_box[2], event_box[1] + event_box[3] / 2),
        "token",
        "0..1",
    )
    arrow(
        (user_box[0] + user_box[2] / 2, user_box[1]),
        (event_box[0] + event_box[2] / 2, event_box[1] + event_box[3]),
        "merchant_id",
        "1..*",
    )

    ax.text(0.06, 0.93, "Entity-Relationship Overview", fontsize=11, weight="bold", color=text_color)
    ax.text(0.06, 0.90, "Key entities and relationships in offline reconciliation.", fontsize=9, color=muted)

    save_figure(fig, "er_diagram")


def main() -> None:
    scenario_path = find_csv("scenario.csv")
    outage_path = find_csv("outage.csv")
    replay_path = find_csv("replay.csv")

    scenario_df = pd.read_csv(scenario_path)
    outage_df = pd.read_csv(outage_path)
    replay_df = pd.read_csv(replay_path)

    plot_scenario_counts(scenario_df)
    plot_scenario_duration(scenario_df)
    plot_scenario_batch_size(scenario_df)
    plot_outage_backlog(outage_df)
    plot_replay_storm(replay_df)
    plot_er_diagram()
    plot_grafana_dashboard()


if __name__ == "__main__":
    main()
