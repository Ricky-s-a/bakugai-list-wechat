# AGENTS.md

AI エージェント向けのルール。手順の実体は docs/ に置き、ここには書かない。

## 作業前に読むもの

- [docs/spec.md](docs/spec.md) — 仕様
- [docs/adr.md](docs/adr.md) — 設計判断
- [docs/development.md](docs/development.md) — 開発手順
- [docs/deployment.md](docs/deployment.md) — デプロイ手順

## 禁止事項

- 明示的な指示なしに、審査提出・正式公開・デプロイを行わない。
- AppSecret、コードアップロード鍵などの秘密情報を
  コミット・出力しない。
- 仕様や設計判断を、ドキュメントを更新せずにコードだけで変えない。
- 同じ手順を複数のファイルにコピーしない。リンクで参照する。
