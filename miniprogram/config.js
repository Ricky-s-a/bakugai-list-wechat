// 云开发の環境 ID。正式 AppID を取得し云开发環境を作成したら（#2, #3）、
// ここに環境 ID を入れると自動でクラウドモードに切り替わる。
// 空の間はローカルのサンプルデータで動く（テスト号でも画面確認できる）。
module.exports = {
  cloudEnvId: 'cloud1-d8gf84xirdf22e4c5',
  // リスト ID。家族で共有する固定値を使う。
  groupId: 'family',
  // 订阅消息テンプレートID（#10）。公众平台で申請したらここに入れる。
  // 空の間は通知ボタン自体を表示しない。
  subscribeTemplateId: 'OaC48KRT1-AjPetNF4U-RvlHhL18upuPzGJy-Gls2Yo'
};
