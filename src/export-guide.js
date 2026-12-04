const exportGuide = {
  zh: {
    title: '還沒有 ZIP？看下載教學',
    steps: [
      '在 Instagram App 開啟個人檔案，點右上角的選單，進入 <strong>Meta 帳號</strong>或<strong>帳號管理中心</strong>。在電腦上，從 Instagram 的「更多」進入「設定」。',
      '在<strong>你的資訊和權限</strong>找到<strong>匯出你的資訊</strong>（也可能顯示「下載你的資訊」）。建立匯出，選擇 Instagram 帳號，再選<strong>匯出到裝置</strong>。',
      '在自訂資料選項中只勾選<strong>訊息</strong>，格式選 <strong>JSON</strong>，日期範圍涵蓋你要做年報的年份，然後開始匯出。',
      '收到 Instagram 的通知或電郵後，回到匯出頁下載完整的 <strong>.zip</strong>。不需解壓縮，可以直接選取 ZIP。',
    ],
    link: '前往 Instagram 匯出頁',
  },
  en: {
    title: 'Need a ZIP? See how to get it',
    steps: [
      'In the Instagram app, open your profile, tap the top-right menu, and go to <strong>Meta Account</strong> or <strong>Accounts Center</strong>. On Instagram.com, open More, then Settings.',
      'Under <strong>Your information and permissions</strong>, open <strong>Export your information</strong> (or Download your information). Create an export, select your Instagram profile, and choose <strong>Export to device</strong>.',
      'Customize the export to include only <strong>Messages</strong>, choose <strong>JSON</strong>, and set a date range that covers your report year. Start the export.',
      'When Instagram notifies you that it’s ready, return to the export page and download the complete <strong>.zip</strong>. You can select the ZIP as-is.',
    ],
    link: 'Open Instagram’s export page',
  },
};

function renderExportGuide(lang) {
  const guide = exportGuide[lang];
  return `<details class="export-guide"><summary>${guide.title}</summary><ol>${guide.steps.map(step => `<li>${step}</li>`).join('')}</ol><a href="https://accountscenter.instagram.com/info_and_permissions/dyi/" target="_blank" rel="noopener noreferrer">${guide.link}</a></details>`;
}
