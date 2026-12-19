"use client";
import { Mail,MessagesSquare,NotebookText,Files,CalendarDays,Table2,FileText,Code2,ListTodo,PanelsTopLeft,ContactRound,Video } from "lucide-react";
import { appById } from "@/lib/apps/catalog";
export function AppIcon({appId,size=24}:{appId:string;size?:number}){
  const app=appById(appId)!;const icons={mail:Mail,messages:MessagesSquare,notebook:NotebookText,files:Files,calendar:CalendarDays,table:Table2,document:FileText,code:Code2,tasks:ListTodo,board:PanelsTopLeft,contacts:ContactRound,video:Video};const Icon=icons[app.icon];
  return <span className="apps-icon" style={{color:app.color,backgroundColor:`${app.color}12`}}><Icon size={size} strokeWidth={1.7}/></span>;
}
