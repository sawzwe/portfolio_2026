import bpy,sys,json,math,time
import numpy as np
import os
ROOT=os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT)
mode=sys.argv[1]; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=int(sys.argv[2]); sc.cycles.use_denoising=True; sc.render.resolution_x,sc.render.resolution_y=960,600; sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=95; sc.render.threads_mode='AUTO'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']
def noise_mat(m,scale=6,amt=.35,bump=.35,rough=.9,vcol=False,color=None):
    m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value=rough
    base=color or tuple(b.inputs['Base Color'].default_value); g=nt.nodes.new('ShaderNodeNewGeometry'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=9; nt.links.new(g.outputs['Position'],n.inputs['Vector'])
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs['Factor'].default_value=1; r=nt.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=1-amt; r.inputs['To Max'].default_value=1+amt; r.inputs['From Min'].default_value=.3; r.inputs['From Max'].default_value=.7; nt.links.new(n.outputs[0],r.inputs['Value'])
    if vcol:
        a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name=vcol; nt.links.new(a.outputs['Color'],mx.inputs[6])
    else: mx.inputs[6].default_value=base
    nt.links.new(r.outputs['Result'],mx.inputs[7]); nt.links.new(mx.outputs[2],b.inputs['Base Color']); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.12; nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs['Normal'],b.inputs['Normal']); return b
def look(cam,p,l):
    from mathutils import Vector
    cam.location=p; cam.rotation_euler=(Vector(l)-Vector(p)).to_track_quat('-Z','Y').to_euler()
cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(cam); sc.camera=cam
def sun(rot,e,col,ang=.03):
    l=bpy.data.lights.new('s','SUN'); l.energy=e; l.color=col; l.angle=ang; o=bpy.data.objects.new('s',l); o.rotation_euler=rot; sc.collection.objects.link(o)
if mode=='scene':
    bpy.ops.import_scene.gltf(filepath='out/world.glb')
    for m in bpy.data.materials:
        n=m.name.split('.')[0]
        if n=='water': b=noise_mat(m,3,.05,.12,.04); b.inputs['Base Color'].default_value=(.02,.1,.13,1); [m.node_tree.links.remove(k) for k in list(b.inputs['Base Color'].links)]
        elif n=='land': noise_mat(m,1.6,.4,.5,.95,vcol='Color' if any('Color' in x.name for me in bpy.data.meshes for x in me.color_attributes) else None)
        elif n=='gold': b=noise_mat(m,8,.1,.05,.25); b.inputs['Metallic'].default_value=1
        elif n in('leaf','leaf2'): b=noise_mat(m,3,.4,.6,.8); b.inputs['Subsurface Weight'].default_value=.0
        elif n=='cloth': b=noise_mat(m,4,.15,.05,.25); b.inputs['Coat Weight'].default_value=.6
        else: noise_mat(m,3,.25,.3,.85)
    names={x.name for me in bpy.data.meshes for x in me.color_attributes}; print('vcol',names)
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type=='VERTEX_COLOR' and names: n.layer_name=sorted(names)[0]
    nt=w.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); cr=nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs['Z'],cr.inputs[0]); nt.links.new(cr.outputs[0],bg.inputs[0]); e=cr.color_ramp.elements; e[0].position=.0; e[0].color=(1,.72,.45,1); e[1].position=.45; e[1].color=(.16,.33,.72,1); k=e.new(.12); k.color=(.75,.72,.78,1); bg.inputs[1].default_value=.75
    sun((math.radians(68),0,math.radians(-62)),6.2,(1,.76,.5),.02); cd.angle=2*math.atan(math.tan(math.radians(34)/2)*1.6); look(cam,(0,-28,10.6),(0,4,4.3)); sc.view_settings.look='AgX - Punchy' if 'AgX - Punchy' in [i.identifier for i in type(sc.view_settings).bl_rna.properties['look'].enum_items] else 'None'; sc.view_settings.exposure=.25; out='shots/blender.jpg'
else:
    H=np.array(json.load(open('out/eroded.json'))).reshape(300,300); H=H[::-1]; N=300; S=10/N
    me=bpy.data.meshes.new('h'); v=[(x*S-5,y*S-5,float(H[y,x])*.045) for y in range(N) for x in range(N)]; f=[(y*N+x,y*N+x+1,(y+1)*N+x+1,(y+1)*N+x) for y in range(N-1) for x in range(N-1)]; me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new('h',me); sc.collection.objects.link(o); me.shade_smooth()
    ca=me.color_attributes.new('Color','FLOAT_COLOR','POINT'); h=H.flatten(); st=[(-1,(.30,.50,.56)),(1.5,(.36,.56,.60)),(1.7,(.62,.70,.50)),(10,(.74,.76,.56)),(20,(.80,.72,.54)),(28,(.72,.62,.52)),(36,(.90,.88,.86)),(60,(.97,.97,.98))]; arr=np.ones((len(h),4),np.float32)
    for c in range(3): arr[:,c]=np.interp(h,[a for a,_ in st],[b[c] for _,b in st])**2.2
    ca.data.foreach_set('color',arr.flatten()); m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1; b.inputs['Specular IOR Level'].default_value=0; a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='Color'; me.materials.append(m)
    cd.type='ORTHO'; cd.ortho_scale=8.6; look(cam,(0,0,20),(0,.0001,0)); sc.view_settings.view_transform='Standard'
    if mode=='flat':
        e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(a.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],nt.nodes['Material Output'].inputs[0]); out='shots/relief-before.jpg'
    else: nt.links.new(a.outputs[0],b.inputs['Base Color']); bg.inputs[0].default_value=(.55,.68,.95,1); bg.inputs[1].default_value=.55; sun((math.radians(56),0,math.radians(-225)),3.1,(1,.93,.8),.12); out='shots/relief.jpg'
sc.render.filepath=ROOT+'/'+out; t=time.time(); bpy.ops.render.render(write_still=True); print(out,round(time.time()-t))
