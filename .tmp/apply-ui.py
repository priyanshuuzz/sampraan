import pathlib

root = pathlib.Path("client/src")
home = root / "pages/Home.tsx"
head = pathlib.Path(".tmp/home.head.tsx").read_text(encoding="utf-8")

head = head.replace(
    'import { AssetSectionNav } from "@/components/AssetSectionNav";',
    'import { AssetSectionNav } from "@/components/AssetSectionNav";\nimport { OverviewPage } from "@/pages/OverviewPage";',
)
head = head.replace("<CommandCenter onNavigate={key => navigate({ key })} />", "<OverviewPage onNavigate={key => navigate({ key })} />")

start = head.index("function CommandCenter(")
end = head.index("\nfunction ", start + 10) + 1
head = head[:start] + head[end:]

home.write_text(head, encoding="utf-8")
print("Home.tsx rebuilt; removed", end - start, "chars of legacy command centre")
