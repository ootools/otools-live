// Compile real SFC templates against an in-memory Vue host; only native/window boundaries are supplied by tests.
import {readFileSync} from 'node:fs';
import {parse,compileScript} from 'vue/compiler-sfc';
import ts from 'typescript';
import * as vue from 'vue';
import type {Component} from 'vue';
export function component(file:URL,imports:Record<string,unknown>):Component {
  const {descriptor}=parse(readFileSync(file,'utf8'),{filename:file.pathname});
  const compiled=compileScript(descriptor,{id:file.pathname,inlineTemplate:true});
  const code=ts.transpileModule(compiled.content,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const module={exports:{} as {default:Component}};
  new Function('require','module','exports',code)((id:string)=>{
    if(id==='vue')return vue;
    if(!(id in imports))throw new Error(`Missing SFC boundary: ${id}`);
    return imports[id];
  },module,module.exports);
  return module.exports.default;
}
export class MemoryNode {
  children:MemoryNode[]=[];parent:MemoryNode|null=null;props:Record<string,any>={};value='';
  listeners:Record<string,(event:any)=>void>={};
  tag:string;text:string;
  constructor(tag:string,text=''){this.tag=tag;this.text=text;}
  addEventListener(event:string,callback:(event:any)=>void){this.listeners[event]=callback;}
  removeEventListener(event:string){delete this.listeners[event];}
}
export function mount(component:Component) {
  const renderer=vue.createRenderer<MemoryNode,MemoryNode>({
    createElement:tag=>new MemoryNode(tag),createText:text=>new MemoryNode('#text',text),createComment:text=>new MemoryNode('#comment',text),
    setText:(node,text)=>{node.text=text;},setElementText:(node,text)=>{node.children=[];node.text=text;},
    parentNode:node=>node.parent,nextSibling:node=>node.parent?.children[node.parent.children.indexOf(node)+1]??null,
    insert(node,parent,anchor){if(node.parent)node.parent.children.splice(node.parent.children.indexOf(node),1);node.parent=parent;const index=anchor?parent.children.indexOf(anchor):-1;parent.children.splice(index<0?parent.children.length:index,0,node);},
    remove(node){if(node.parent)node.parent.children.splice(node.parent.children.indexOf(node),1);node.parent=null;},
    patchProp(node,key,_old,value){node.props[key]=value;},
  });
  const root=new MemoryNode('root'),app=renderer.createApp(component);app.mount(root);
  function find(test:(node:MemoryNode)=>boolean,node=root):MemoryNode|undefined {if(test(node))return node;for(const child of node.children){const found=find(test,child);if(found)return found;}}
  return {root,find,unmount:()=>app.unmount()};
}
