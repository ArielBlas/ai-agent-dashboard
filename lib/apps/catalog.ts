export const apps = [
  { id:"gmail", name:"Gmail", category:"Communication", color:"#dc5547", icon:"mail", description:"Find emails, summarize threads and draft or send replies.", examples:["Summarize unread emails", "Draft a reply"] },
  { id:"slack", name:"Slack", category:"Communication", color:"#6a3871", icon:"messages", description:"Find conversations, catch up on channels and send updates.", examples:["Catch up on a channel", "Send a team update"] },
  { id:"notion", name:"Notion", category:"Knowledge", color:"#252b36", icon:"notebook", description:"Search your workspace and organize pages and databases.", examples:["Find project notes", "Create a page"] },
  { id:"googledrive", name:"Google Drive", category:"Files", color:"#35a46b", icon:"files", description:"Find files, explore folders and organize shared documents.", examples:["Find a document", "Organize a folder"] },
  { id:"googlecalendar", name:"Google Calendar", category:"Productivity", color:"#4285f4", icon:"calendar", description:"Check your agenda, find availability and schedule events.", examples:["Show this week’s agenda", "Schedule a meeting"] },
  { id:"googlesheets", name:"Google Sheets", category:"Productivity", color:"#219563", icon:"table", description:"Read spreadsheet data and maintain tables and reports.", examples:["Analyze a spreadsheet", "Update a row"] },
  { id:"googledocs", name:"Google Docs", category:"Knowledge", color:"#4285f4", icon:"document", description:"Read documents and create or edit written content.", examples:["Summarize a document", "Write a project brief"] },
  { id:"github", name:"GitHub", category:"Development", color:"#24292f", icon:"code", description:"Explore repositories, issues and pull requests.", examples:["Review open issues", "Create an issue"] },
  { id:"microsoft_teams", name:"Microsoft Teams", category:"Communication", color:"#6264a7", icon:"messages", description:"Work with team conversations, channels and meetings.", examples:["Find a team discussion", "Post a channel update"] },
  { id:"outlook", name:"Outlook", category:"Communication", color:"#0878d4", icon:"mail", description:"Find messages and manage your Microsoft email workflow.", examples:["Summarize my inbox", "Draft an email"] },
  { id:"dropbox", name:"Dropbox", category:"Files", color:"#1261fe", icon:"files", description:"Search files and keep cloud folders organized.", examples:["Find a shared file", "Organize documents"] },
  { id:"linear", name:"Linear", category:"Project management", color:"#6458e8", icon:"tasks", description:"Track issues, projects and your team’s priorities.", examples:["Show assigned issues", "Create an issue"] },
  { id:"asana", name:"Asana", category:"Project management", color:"#ed7083", icon:"tasks", description:"Review projects and keep tasks moving forward.", examples:["List overdue tasks", "Create a project task"] },
  { id:"trello", name:"Trello", category:"Project management", color:"#2378bd", icon:"board", description:"Explore boards, manage cards and organize team work.", examples:["Summarize a board", "Add a card"] },
  { id:"clickup", name:"ClickUp", category:"Project management", color:"#7b68ee", icon:"tasks", description:"Find tasks, review progress and update your workspace.", examples:["Review my tasks", "Update task status"] },
  { id:"airtable", name:"Airtable", category:"Productivity", color:"#e6a72b", icon:"table", description:"Read and maintain records in your connected bases.", examples:["Find matching records", "Add a record"] },
  { id:"hubspot", name:"HubSpot", category:"CRM", color:"#f1764c", icon:"contacts", description:"Find contacts, review deals and maintain CRM records.", examples:["Summarize a deal", "Update a contact"] },
  { id:"salesforce", name:"Salesforce", category:"CRM", color:"#159bd7", icon:"contacts", description:"Explore customer records, opportunities and sales activity.", examples:["Review opportunities", "Create a CRM record"] },
  { id:"calendly", name:"Calendly", category:"Productivity", color:"#006bff", icon:"calendar", description:"Review scheduled meetings and event availability.", examples:["Show upcoming meetings", "Find an event type"] },
  { id:"zoom", name:"Zoom", category:"Communication", color:"#2d8cff", icon:"video", description:"Find meetings and help organize your video calls.", examples:["List upcoming meetings", "Schedule a call"] },
] as const;
export type AppId = typeof apps[number]["id"];
export const appById = (id:string) => apps.find(app=>app.id===id);
export type AppConnectionStatus = "connected" | "not_connected" | "pending" | "expired" | "error";
export type AppConnection = { appId:AppId; status:AppConnectionStatus; message:string; verifiedAt?:string };
export type AppsResponse = { configured:boolean; connections:AppConnection[]; error?:string };
