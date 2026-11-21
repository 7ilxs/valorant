import { AgentId } from './types';

export const SKETCHFAB_COLLECTION_URL = 'https://sketchfab.com/ILilMitch/collections/valorant-agents-5a2b66a46520499194b512e8ede1f6c0';
export const SKETCHFAB_AUTHOR = 'ILilMitch';

export interface SketchfabAgentSkin {
  agentId: AgentId;
  uid: string;
  name: string;
  viewerUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  faceCount: number;
  bodyDiffuseUrl: string;
  remoteBodyDiffuseUrl: string;
  bodyNormalUrl: string;
  remoteBodyNormalUrl: string;
  hairDiffuseUrl: string;
  remoteHairDiffuseUrl: string;
  eyeDiffuseUrl: string;
  textureNames: string[];
}

export const SKETCHFAB_AGENTS: Partial<Record<AgentId, SketchfabAgentSkin>> = {
  "vyse": {
    "agentId": "vyse",
    "uid": "de98b0ea7a424a93b6d10e3c59a3d422",
    "name": "Vyse | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/vyse-valorant-de98b0ea7a424a93b6d10e3c59a3d422",
    "embedUrl": "https://sketchfab.com/models/de98b0ea7a424a93b6d10e3c59a3d422/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/de98b0ea7a424a93b6d10e3c59a3d422/thumbnails/0194cbe750ae4831a7f76a9143883cf0/32f80522af334635ab45b76d03b8c8f6.jpeg",
    "faceCount": 20067,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_vyse_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/de98b0ea7a424a93b6d10e3c59a3d422/3ee9b43f2ce24fc7be34716c7f293998/textures/6e258bca3aeb44a68799c9c8949a4592/26f8afb4edf949db9eeb3bba384dbe1c.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_vyse_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/de98b0ea7a424a93b6d10e3c59a3d422/3ee9b43f2ce24fc7be34716c7f293998/textures/86ff0896b9844cd5885177fccf591de0/47a39f5523df4a3da525be981573f31e.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Nox_S0_MI_MetallicRoughness_0.png",
      "TP_Nox_S0_DF_2.png",
      "TP_Nox_S0_MI_Emissive_1.png",
      "TP_Nox_S0_NM_3.png",
      "TP_Nox_S0_MI_MetallicRoughness_0@channels=G.png",
      "TP_Nox_S0_MI_MetallicRoughness_0@channels=B.png"
    ]
  },
  "clove": {
    "agentId": "clove",
    "uid": "c635554bd74145c88f06101e9d297f61",
    "name": "Clove | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/clove-valorant-c635554bd74145c88f06101e9d297f61",
    "embedUrl": "https://sketchfab.com/models/c635554bd74145c88f06101e9d297f61/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/c635554bd74145c88f06101e9d297f61/thumbnails/261957ace13442c39741b739b65a3bf3/415c8b902df04a479a65f56ffec25c57.jpeg",
    "faceCount": 12303,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_clove_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/c635554bd74145c88f06101e9d297f61/f8bdbe04893f4465a5960c8c09e33c8b/textures/7e73e31602be4cfebadf2644654fad72/4ee2fcf9e68b455ea161c8e010f55bdb.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_clove_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/c635554bd74145c88f06101e9d297f61/f8bdbe04893f4465a5960c8c09e33c8b/textures/a3e685818d5e408e92dbba453d6c2422/64dd2778039d44a0826be09f7e8a1b14.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_clove_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/c635554bd74145c88f06101e9d297f61/f8bdbe04893f4465a5960c8c09e33c8b/textures/3548e7c5f12443bd9bd2b06acdf965d6/fdc76e00e96a41c899e1d5ec3aaa7e1d.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Smonk_S0_Hair_DF_1.png",
      "TP_Smonk_S0_DF_3.png",
      "TP_Core_Eye_MI_Clove2_BaseColor_0.png",
      "TP_Smonk_S0_Hair_NM_2.png",
      "TP_Smonk_S0_NM_4.png"
    ]
  },
  "yoru": {
    "agentId": "yoru",
    "uid": "fc18a9e15b224f258d072915cc4a48a1",
    "name": "Yoru | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/yoru-valorant-fc18a9e15b224f258d072915cc4a48a1",
    "embedUrl": "https://sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/thumbnails/ac2d469955134354a72ab42231c81516/e27d595e86c64b2faec47ec093dae3eb.jpeg",
    "faceCount": 23683,
    "bodyDiffuseUrl": "/sketchfab/textures/yoru_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/3caede0200bd4821abf34183708df146/textures/86d6fe5223da415497306c3d660d873f/9df815a36da74f4582881f5bfdf43fc4.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/yoru_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/3caede0200bd4821abf34183708df146/textures/0cedc87bceff4d8db8479215e9213b75/ab3f3df6b7484314bb8133847d4c1fc9.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/yoru_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/3caede0200bd4821abf34183708df146/textures/53d4e952fd854f5784eff94b41733801/fc1346861c3e482287f00fdd95f3e2cc.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/fc18a9e15b224f258d072915cc4a48a1/3caede0200bd4821abf34183708df146/textures/dcad2322746f44f5b1f3b075d4defd28/2477262b82564b13bb444816a37baa49.jpeg",
    "textureNames": [
      "TP_Stealth_S0_NM_2.png",
      "TP_Stealth_S0_Hair_NM_4.png",
      "TP_Stealth_S0_Hair_DF_3.png",
      "TP_Stealth_S0_DF_1.png",
      "TP_Core_Eye_MI_Yoru_BaseColor_0.png"
    ]
  },
  "sova": {
    "agentId": "sova",
    "uid": "5fa526932a9c4e92a04e2e87b736176e",
    "name": "Sova | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/sova-valorant-5fa526932a9c4e92a04e2e87b736176e",
    "embedUrl": "https://sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/thumbnails/960b9e65f6c9425aad9da87b6c54f936/5de12b82ff6445ca94598d8010ad3bbb.jpeg",
    "faceCount": 24528,
    "bodyDiffuseUrl": "/sketchfab/textures/sova_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/4b820a25fe824c1d80dd381df3a2c981/textures/862c9752009244eaa0e6cf8e65b71d96/23c6a8ad6e264cacbe827c6f8fc253f2.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/sova_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/4b820a25fe824c1d80dd381df3a2c981/textures/c7c3f937fb0b44d5bcbb5364d2334884/e48c962fcf2f4ed1b1133cd6bf19cfb0.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/sova_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/4b820a25fe824c1d80dd381df3a2c981/textures/c1c58e5055a2471695c90bb3f240e3e1/93921e072122457c814aaade3f43cedc.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/5fa526932a9c4e92a04e2e87b736176e/4b820a25fe824c1d80dd381df3a2c981/textures/7721439af39345b5b127337ef2dcb7a7/55ad18019642485991cf6578f53768dd.jpeg",
    "textureNames": [
      "Hunter_S0_OwlDrone_NM_9.png",
      "TP_Hunter_E_GauntletMode_S0_MI_Occlusion_3@channels=R.png",
      "TP_Core_Eye_MI_Sova_BaseColor_2.png",
      "TP_Hunter_S0_Body_DF_4.png",
      "HunterBow_S0_NM_7.png",
      "TP_Hunter_S0_Hair_DF_10.png",
      "TP_Hunter_S0_Body_NM_5.png",
      "TP_Hunter_BowProp_S0_MI_Occlusion_1@channels=R.png",
      "TP_Hunter_S0_Hair_NM_11.png",
      "HunterBow_S0_DF_6.png",
      "Hunter_S0_OwlDrone_DF_8.png",
      "Hunter_Bow_Emissive_S0_MI_Sova_BaseColor_0.png"
    ]
  },
  "viper": {
    "agentId": "viper",
    "uid": "b87e903a5f2740e296b024394419256b",
    "name": "Viper (Masked) | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/viper-masked-valorant-b87e903a5f2740e296b024394419256b",
    "embedUrl": "https://sketchfab.com/models/b87e903a5f2740e296b024394419256b/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/b87e903a5f2740e296b024394419256b/thumbnails/dff99703639044fbbe890a80c5ef2a43/4c2c7dfa081a4865a4af9591256f6f4a.jpeg",
    "faceCount": 26229,
    "bodyDiffuseUrl": "/sketchfab/textures/viper_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/b87e903a5f2740e296b024394419256b/4844be09bcaf4c2e8e0520b4c90cce94/textures/e8df665a4fc749aab4a5d8783101d794/51368c4755a749c29a57ddb6ef16ef2a.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/viper_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/b87e903a5f2740e296b024394419256b/4844be09bcaf4c2e8e0520b4c90cce94/textures/e039092e669d41189739112df48e3d65/904cf0b543e24a078100a86f2a4429ca.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/viper_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/b87e903a5f2740e296b024394419256b/4844be09bcaf4c2e8e0520b4c90cce94/textures/e5d4a03af41b4f93a6bc421661700d9f/5a04f23187af486ba36bb9a20589f1d0.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/b87e903a5f2740e296b024394419256b/4844be09bcaf4c2e8e0520b4c90cce94/textures/2fc118fec11b462fb047bcb4d38b8861/8b1d26f079d14bcebc8b7aa112d7722e.jpeg",
    "textureNames": [
      "TP_Core_Eye_MI_Viper_BaseColor_0.png",
      "TP_Pandemic_S0_Props_DF_5.png",
      "Pandemic_S0_TP_Hair_NM_2.png",
      "TP_Pandemic_S0_Props_NM_6.png",
      "TP_Pandemic_S0_NM_4.png",
      "Pandemic_S0_TP_Hair_DF_1.png",
      "TP_Pandemic_S0_DF_3.png"
    ]
  },
  "skye": {
    "agentId": "skye",
    "uid": "72e842b7c9614916a916307b8fa7fc86",
    "name": "Skye | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/skye-valorant-72e842b7c9614916a916307b8fa7fc86",
    "embedUrl": "https://sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/thumbnails/1c3ceef9718d4fd58c19e220208255f1/e04331f02c224d11b76f3174fc59d411.jpeg",
    "faceCount": 24750,
    "bodyDiffuseUrl": "/sketchfab/textures/skye_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/0599cef5fbd84439aef95e02cf5b8011/textures/ecb00437388b4155a2ee6035f033db1f/c616254a3a4541809e54aa11012ff970.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/skye_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/0599cef5fbd84439aef95e02cf5b8011/textures/018eae39547b433b83c02fd8f5ee4ed9/4aa491a57a7f447297c58acaa523eaca.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/skye_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/0599cef5fbd84439aef95e02cf5b8011/textures/a5e6e5f418b74de49e1411e9d66d77b5/a5b17662bd504e319c82843aebc1fc00.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/72e842b7c9614916a916307b8fa7fc86/0599cef5fbd84439aef95e02cf5b8011/textures/db29aa5f5ae5499f87a215f08f89b4a5/0318dd95073e4b12a750745c7bf3132a.jpeg",
    "textureNames": [
      "TP_Guide_S0_NM_2.png",
      "TP_Guide_S0_Hair_NM_4.png",
      "TP_Guide_S0_Hair_DF_3.png",
      "TP_Core_Eye_MI_Skye_BaseColor_0.png",
      "TP_Guide_S0_DF_1.png"
    ]
  },
  "sage": {
    "agentId": "sage",
    "uid": "17612cddefbc4f92acddc5fe76625bc2",
    "name": "Sage | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/sage-valorant-17612cddefbc4f92acddc5fe76625bc2",
    "embedUrl": "https://sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/thumbnails/30d27a762ddb444486a64af8b2609ea0/53ecfebce3bc4908a932b0572d5b5e1e.jpeg",
    "faceCount": 36988,
    "bodyDiffuseUrl": "/sketchfab/textures/sage_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/fd6ca0172d3a46628abd21ccff58fa85/textures/0eec55eb2a764870b5364396e7dfaf1e/259d43f3ec5b4e9faa6e7b641c37ffe1.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/sage_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/fd6ca0172d3a46628abd21ccff58fa85/textures/48d573cbb3d9470d923422cece993ad8/9368466a4b4a404082aee93b9d1ebecb.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/sage_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/fd6ca0172d3a46628abd21ccff58fa85/textures/feaf681a02154ec89557aeb43d7677e0/9077b687a89f4b70929cab83f67bec20.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/17612cddefbc4f92acddc5fe76625bc2/fd6ca0172d3a46628abd21ccff58fa85/textures/f71eda0d50904a74be94095799b100e7/452645d5401b42d08817854dd92cc48d.jpeg",
    "textureNames": [
      "TP_Thorne_S0_DF_3.png",
      "TP_Thorne_S0_NM_4.png",
      "TP_Thorne_S0_Hair_NM_2.png",
      "TP_Core_Eye_MI_Sage_BaseColor_0.png",
      "TP_Thorne_S0_Hair_DF_1.png"
    ]
  },
  "reyna": {
    "agentId": "reyna",
    "uid": "ab396204a26847008851950289d65962",
    "name": "Reyna | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/reyna-valorant-ab396204a26847008851950289d65962",
    "embedUrl": "https://sketchfab.com/models/ab396204a26847008851950289d65962/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/ab396204a26847008851950289d65962/thumbnails/2e1142b4f30b4fda9334d436dd88a112/a8d34d3a87ad4e90aaf757a4ed36810b.jpeg",
    "faceCount": 36566,
    "bodyDiffuseUrl": "/sketchfab/textures/reyna_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/ab396204a26847008851950289d65962/dee72d2c72e9448691ef377eb1c5b9bf/textures/06dd4f17dc7e40c49ca5f8aa8c33eb1f/837b2af8069f443bbe2ca0ae858c05da.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/reyna_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/ab396204a26847008851950289d65962/dee72d2c72e9448691ef377eb1c5b9bf/textures/a5297ce94f61448a836e528beaa6bc22/35843ff353ff49bea4ef0f0c42ee505c.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/reyna_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/ab396204a26847008851950289d65962/dee72d2c72e9448691ef377eb1c5b9bf/textures/9c95ea7751c9443e85a8cf5876d3d1b9/f19cb562cc0246a6a5e28007c0388875.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/ab396204a26847008851950289d65962/dee72d2c72e9448691ef377eb1c5b9bf/textures/ff6d5639f9744f9dbf43b5414d97d66a/c9a7229e2a5248bc838a189fb1b03df8.jpeg",
    "textureNames": [
      "TP_Vampire_S0_DF_1.png",
      "TP_Vampire_S0_Hair_NM_4.png",
      "TP_Vampire_S0_Hair_DF_3.png",
      "TP_Vampire_S0_NM_2.png",
      "TP_Core_Eye_MI_Reyna_BaseColor_0.png"
    ]
  },
  "raze": {
    "agentId": "raze",
    "uid": "4d005decbf2b47178123123401a25774",
    "name": "Raze | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/raze-valorant-4d005decbf2b47178123123401a25774",
    "embedUrl": "https://sketchfab.com/models/4d005decbf2b47178123123401a25774/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/4d005decbf2b47178123123401a25774/thumbnails/4b79eedc2af843dcaaf80421cf09d6b7/609fd1dc359742ac926718cb9301b279.jpeg",
    "faceCount": 23121,
    "bodyDiffuseUrl": "/sketchfab/textures/raze_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/4d005decbf2b47178123123401a25774/c74b0b12fd4c4d74b21b2a6bc2ca74de/textures/90ace0e1a5be4eacb85f2eb6d3880a0e/7b6240fc41e44b3eb73acbb032efbb90.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/raze_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/4d005decbf2b47178123123401a25774/c74b0b12fd4c4d74b21b2a6bc2ca74de/textures/2785bb4c363142059137772a6911754d/e074689d2ced4698bb7b58d9f52bbe84.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/4d005decbf2b47178123123401a25774/c74b0b12fd4c4d74b21b2a6bc2ca74de/textures/7bec6568b8534a6981ed546ad0924845/3b79b33338d140b793f61b19f3aedff2.jpeg",
    "textureNames": [
      "TP_Clay_S0_NM_4.png",
      "Clay_S0_Ability4_NM_01_6.png",
      "TP_Core_Eye_MI_Raze_BaseColor_0.png",
      "TP_Clay_S0_DF_3.png",
      "RocketLauncher_Clay_MI_NM_2.png",
      "RocketLauncher_Clay_MI_DF_1.png",
      "Clay_S0_Ability4_DF_01_5.png"
    ]
  },
  "phoenix": {
    "agentId": "phoenix",
    "uid": "ed6fdbf91b8b42b1a899e82f520f1fb3",
    "name": "Phoenix | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/phoenix-valorant-ed6fdbf91b8b42b1a899e82f520f1fb3",
    "embedUrl": "https://sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/thumbnails/b9e6c0e155c4487993c162bdd8151ff8/c57e80784b6a48b58c1ec8a3a441c455.jpeg",
    "faceCount": 22346,
    "bodyDiffuseUrl": "/sketchfab/textures/phoenix_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/47c8cdf5514a4039a51dcb0e17802e1b/textures/d061dbaa87124b8c916425e041d3880e/af6156b97aec439fabd13e0085d44fbf.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/phoenix_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/47c8cdf5514a4039a51dcb0e17802e1b/textures/2246fca425be4afe9c8f61ca01182979/70530ce8d14d49bfa3d05831875e0e8c.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/phoenix_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/47c8cdf5514a4039a51dcb0e17802e1b/textures/47b117f8da79485fb62f7f697e8a4108/f94e6e410e394f70a70499c2f3d104ce.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/ed6fdbf91b8b42b1a899e82f520f1fb3/47c8cdf5514a4039a51dcb0e17802e1b/textures/1098e2f3b03c4c46b984abe4a5775117/9280643b6f8346e480662f05ff7a4421.jpeg",
    "textureNames": [
      "TP_Core_Eye_MI_Phoenix_BaseColor_0.png",
      "TP_Phoenix_S0_NM_2.png",
      "TP_Phoenix_S0_Hair_DF_3.png",
      "TP_Phoenix_S0_Hair_NM_4.png",
      "TP_Phoenix_S0_DF_1.png"
    ]
  },
  "omen": {
    "agentId": "omen",
    "uid": "983679f060524d5685ddd442ab67784a",
    "name": "Omen | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/omen-valorant-983679f060524d5685ddd442ab67784a",
    "embedUrl": "https://sketchfab.com/models/983679f060524d5685ddd442ab67784a/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/983679f060524d5685ddd442ab67784a/thumbnails/1780ed6994ba450c94fa27cd245d5173/06a9609b09a14d139f423ba8d95b2eb0.jpeg",
    "faceCount": 23351,
    "bodyDiffuseUrl": "/sketchfab/textures/omen_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/983679f060524d5685ddd442ab67784a/2267dc400e02431082129517af09a94b/textures/4a5addd581e443d1a39f9541e08cef41/205247f7ede048baad5465d8dc41c636.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/omen_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/983679f060524d5685ddd442ab67784a/2267dc400e02431082129517af09a94b/textures/99a33e1919de4153b7f42c877ec11a8c/efc7fab4ee3b4c78b14cfc6d2e1b4aa5.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "",
    "textureNames": [
      "TP_Wraith_S0_DF_0.png",
      "TP_Wraith_S0_NM_1.png"
    ]
  },
  "neon": {
    "agentId": "neon",
    "uid": "23cb65b32a394a82a5bf7cebc1990a68",
    "name": "Neon | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/neon-valorant-23cb65b32a394a82a5bf7cebc1990a68",
    "embedUrl": "https://sketchfab.com/models/23cb65b32a394a82a5bf7cebc1990a68/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/23cb65b32a394a82a5bf7cebc1990a68/thumbnails/087e5b67cb6f48ea8135b04901cb0b91/2006fac1e76f4fe79970ef6f2aa112ca.jpeg",
    "faceCount": 39024,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_neon_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/23cb65b32a394a82a5bf7cebc1990a68/b86bf38e641e4090aeda15e0f5550e91/textures/9dbaa9d16d874b72b7efefa31601e4a4/eda8f239cffd476cb70b820e537915e4.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_neon_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/23cb65b32a394a82a5bf7cebc1990a68/b86bf38e641e4090aeda15e0f5550e91/textures/3547c9c90edf4f2d885d96ef0e9f5172/0c64de9ff9f74ae7a7e57f07e8740a13.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_neon_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/23cb65b32a394a82a5bf7cebc1990a68/b86bf38e641e4090aeda15e0f5550e91/textures/7a7b319369a243ee8178016f77bf3141/b5e173f872a24101bb2d52b55b785504.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Core_Eye_MI_Neon_BaseColor_0.png",
      "TP_Sprinter_S0_NM_2.png",
      "TP_Sprinter_S0_Hair_DF_3.png",
      "TP_Sprinter_S0_DF_1.png",
      "TP_Sprinter_S0_Hair_NM_4.png"
    ]
  },
  "killjoy": {
    "agentId": "killjoy",
    "uid": "72727d7366b44f65b18510f37dfe4e37",
    "name": "Killjoy | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/killjoy-valorant-72727d7366b44f65b18510f37dfe4e37",
    "embedUrl": "https://sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/thumbnails/55e65108919449c391a628a6d309419a/ebb27a6234134a34875de034aa1a4144.jpeg",
    "faceCount": 22089,
    "bodyDiffuseUrl": "/sketchfab/textures/killjoy_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/f8ee8969a6ed460bbfa025802b26ba27/textures/8bb6768d487546adbec933710eade5db/a5952b4da74f4d16b2be5383ef4543c0.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/killjoy_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/f8ee8969a6ed460bbfa025802b26ba27/textures/8d785a773893485ead123107fbfe810a/d0d0679ed68e4f5da979e76ef99d2173.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/killjoy_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/f8ee8969a6ed460bbfa025802b26ba27/textures/cb1e548e932e44d288c86e3a7250e7c1/cb5706094cf147a98f8dd9243fc40b2f.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/72727d7366b44f65b18510f37dfe4e37/f8ee8969a6ed460bbfa025802b26ba27/textures/3610ab1da7e1400a992583e1622472b1/8ffc965dd2214f84af667b315105f0b2.jpeg",
    "textureNames": [
      "TP_Core_Eye_MI_Killjoy_BaseColor_0.png",
      "TP_Killjoy_S0_Hair_NM_2.png",
      "TP_Killjoy_S0_DF_3.png",
      "TP_Killjoy_S0_Body_NM_4.png",
      "TP_Killjoy_S0_Hair_DF_1.png"
    ]
  },
  "kayo": {
    "agentId": "kayo",
    "uid": "586f10296d514787bdd00dc3236ee475",
    "name": "Kay/o | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/kayo-valorant-586f10296d514787bdd00dc3236ee475",
    "embedUrl": "https://sketchfab.com/models/586f10296d514787bdd00dc3236ee475/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/586f10296d514787bdd00dc3236ee475/thumbnails/4cdd948b1afb44c1b456bf0d7bd5de3c/30602d0949c748959e75693f8b9c0025.jpeg",
    "faceCount": 21156,
    "bodyDiffuseUrl": "/sketchfab/textures/kayo_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/586f10296d514787bdd00dc3236ee475/09db95bded55480aa7ada4cfee596560/textures/6c66b41d41d245d5a63940b68149c2f2/3820af9d2e854a73ad906544d62e965d.jpeg",
    "bodyNormalUrl": "",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/586f10296d514787bdd00dc3236ee475/09db95bded55480aa7ada4cfee596560/textures/15e03d69f36e4a978f99079094e814f4/0e18c158053540b596124b31cd8311ab.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "",
    "textureNames": [
      "TP_Grenadier_S0_NM_3.png",
      "TP_Grenadier_S0_MRAE_2@channels=B.png",
      "TP_Grenadier_S0_DF_0.png",
      "TP_Grenadier_S0_MRAE_2@channels=G.png",
      "TP_Grenadier_S0_MRAE_2@channels=R.png"
    ]
  },
  "jett": {
    "agentId": "jett",
    "uid": "f6cc2de8bb9e4881a8af4d481044074d",
    "name": "Jett | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/jett-valorant-f6cc2de8bb9e4881a8af4d481044074d",
    "embedUrl": "https://sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/thumbnails/3174d97c542b43fb88f2edd366662737/6d607f56fd864451a875431dc80b7bba.jpeg",
    "faceCount": 42884,
    "bodyDiffuseUrl": "/sketchfab/textures/jett_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/538ad7a7cde94a2c885eae5f5358f3af/textures/31b92c8c382340c79422c96cbbf09540/e3a409a983054847819298884fedb345.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/jett_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/538ad7a7cde94a2c885eae5f5358f3af/textures/8fe7421704ce4a9da1c2e187c282107d/0651ab16f32f494a82c7bbd75d912d5b.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/jett_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/538ad7a7cde94a2c885eae5f5358f3af/textures/db837ce28cd44642a7dc5a6311d99e79/9e0710f2ca6f496c8e6ba9aa07c64e0b.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/f6cc2de8bb9e4881a8af4d481044074d/538ad7a7cde94a2c885eae5f5358f3af/textures/9aef28f4746f488c90af7a18e68f4654/e7a0e7317cec47b6be0ed662fec53fa6.jpeg",
    "textureNames": [
      "TP_Wushu_S0_Hair_NM_4.png",
      "TP_Wushu_S0_DF_1.png",
      "TP_Wushu_S0_NM_2.png",
      "TP_Core_Eye_MI_Jett2_BaseColor_0.png",
      "TP_Wushu_S0_Hair_DF_3.png"
    ]
  },
  "iso": {
    "agentId": "iso",
    "uid": "ec862c284e7d490eada1bbcd48ac571a",
    "name": "Iso | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/iso-valorant-ec862c284e7d490eada1bbcd48ac571a",
    "embedUrl": "https://sketchfab.com/models/ec862c284e7d490eada1bbcd48ac571a/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/ec862c284e7d490eada1bbcd48ac571a/thumbnails/9ac61d2d500f4d57bf3f120bbed38e79/39a5f2ec307c414893fe5242404211f0.jpeg",
    "faceCount": 20012,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_iso_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/ec862c284e7d490eada1bbcd48ac571a/9f8041774c8148408c53fa43fb1a75b7/textures/7e7761c478434ddd9344db3d8e9c5f50/4c90b969c0ce448f866a7025100489a5.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_iso_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/ec862c284e7d490eada1bbcd48ac571a/9f8041774c8148408c53fa43fb1a75b7/textures/bddb92515de345ee8d162dfbdac595c5/8c5ab334bb1f4998897719cd6034197c.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_iso_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/ec862c284e7d490eada1bbcd48ac571a/9f8041774c8148408c53fa43fb1a75b7/textures/2f5c2ab42d69435aa233f75626c35dc4/c6fc9542ed0444ab8db1712740a2f771.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Sequoia_S0_Hair_DF_1.png",
      "TP_Core_Eye_MI_Iso_BaseColor_0.png",
      "TP_Sequoia_S0_DF_3.png",
      "TP_Sequoia_S0_NM_4.png",
      "TP_Sequoia_S0_Hair_NM_2.png"
    ]
  },
  "harbor": {
    "agentId": "harbor",
    "uid": "77d0b82077764e2292edb0916ec16628",
    "name": "Harbor | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/harbor-valorant-77d0b82077764e2292edb0916ec16628",
    "embedUrl": "https://sketchfab.com/models/77d0b82077764e2292edb0916ec16628/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/77d0b82077764e2292edb0916ec16628/thumbnails/47fc6ba4b7004d05a1c2566388cbb518/5ede312cfa974ed5a8ff7c55da0987a4.jpeg",
    "faceCount": 20145,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_harbor_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/77d0b82077764e2292edb0916ec16628/d20a964a48be44c0935fe2cc4d02342e/textures/6cd37fc24850486c89d6e9ff7cf4555a/747423926c874b2fa62cd4ea1cf05ba4.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_harbor_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/77d0b82077764e2292edb0916ec16628/d20a964a48be44c0935fe2cc4d02342e/textures/26e5ce3d676d42be8926bde77793f497/3787935822174f2f8946b17bc1fb2994.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_harbor_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/77d0b82077764e2292edb0916ec16628/d20a964a48be44c0935fe2cc4d02342e/textures/6ebb103a22b94c64a30e926df218c763/30790b09445b4219b5eeb66ed8ae48b7.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Mage_S0_Hair_NM_5.png",
      "TP_Mage_S0_NM_3.png",
      "TP_Mage_S0_DF_2.png",
      "TP_Core_Eye_MI_Harbor_BaseColor_1.png",
      "TP_Mage_S0_Hair_DF_4.png",
      "FP_Mage_SO_Orb_mask_3P_Mat_BaseColor_0.png"
    ]
  },
  "gekko": {
    "agentId": "gekko",
    "uid": "0a2a12b6f5294755b21224cd6ea62bef",
    "name": "Gekko | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/gekko-valorant-0a2a12b6f5294755b21224cd6ea62bef",
    "embedUrl": "https://sketchfab.com/models/0a2a12b6f5294755b21224cd6ea62bef/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/0a2a12b6f5294755b21224cd6ea62bef/thumbnails/7de254d0cf5e43fab07be64c561999ed/6b923468886a452e941bffecef3ee361.jpeg",
    "faceCount": 19966,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_gekko_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/0a2a12b6f5294755b21224cd6ea62bef/7c8e2140bbfa498d8fc2b8c55a49f442/textures/eb6eae4c7b944e4f912f880a3ea38b4d/cf9ee2b8b1114601a6c582e094321091.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_gekko_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/0a2a12b6f5294755b21224cd6ea62bef/7c8e2140bbfa498d8fc2b8c55a49f442/textures/90e40142d55d416aa7ed644275c3867f/1aed4cef4c8d46498dcc10a64f73bf5d.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_AggroBot_S0_NM_2.png",
      "TP_Core_Eye_MI_Gekko_BaseColor_0.png",
      "TP_AggroBot_S0_DF_1.png"
    ]
  },
  "fade": {
    "agentId": "fade",
    "uid": "da8a527b0ec7468a835c78ef59754b4b",
    "name": "Fade | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/fade-valorant-da8a527b0ec7468a835c78ef59754b4b",
    "embedUrl": "https://sketchfab.com/models/da8a527b0ec7468a835c78ef59754b4b/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/da8a527b0ec7468a835c78ef59754b4b/thumbnails/8e5a0ef5ee1d4fd09c3cee27a25021be/07fa97b691554c2691c8363bf66acbe0.jpeg",
    "faceCount": 20903,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_fade_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/da8a527b0ec7468a835c78ef59754b4b/2f64f83704d2497b97c2b8f81f1cc0a6/textures/5fc606659ae54bddb58a372317a75418/fda582dcd2904f658061ef98c8729bb7.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_fade_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/da8a527b0ec7468a835c78ef59754b4b/2f64f83704d2497b97c2b8f81f1cc0a6/textures/59ceddec8be345d4b49d28238379669f/ae31bd519d924e7fbe5587e60d4bc383.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_fade_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/da8a527b0ec7468a835c78ef59754b4b/2f64f83704d2497b97c2b8f81f1cc0a6/textures/efdb6814968740eca5cb702db3d421cd/0459dbb1e1354b8795313ad31b9e5fcb.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_BountyHunter_S0_NM_4.png",
      "TP_BountyHunter_S0_DF_3.png",
      "TP_BountyHunter_S0_Hair_NM_2.png",
      "TP_Core_Eye_MI_Fade_BaseColor_0.png",
      "TP_BountyHunter_S0_Hair_DF_1.png"
    ]
  },
  "deadlock": {
    "agentId": "deadlock",
    "uid": "3f53d986141c45fcbda7c4ff82e3ce51",
    "name": "Deadlock | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/deadlock-valorant-3f53d986141c45fcbda7c4ff82e3ce51",
    "embedUrl": "https://sketchfab.com/models/3f53d986141c45fcbda7c4ff82e3ce51/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/3f53d986141c45fcbda7c4ff82e3ce51/thumbnails/044e4c441f0948deb1a2e1fd00581c23/06dfe595674340e6aaf314cba3a853c3.jpeg",
    "faceCount": 24993,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_deadlock_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/3f53d986141c45fcbda7c4ff82e3ce51/acaf2b1365164127a6ee8855e734345a/textures/e49c8f1f7dd646f1bf34851ff3d1f135/af523a8fb9cc472bba3b000f857f5e9f.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_deadlock_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/3f53d986141c45fcbda7c4ff82e3ce51/acaf2b1365164127a6ee8855e734345a/textures/3b6164745c204be9b79ee96f4f5687c9/dcfbebfed20949d088c471608eccf8a6.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_deadlock_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/3f53d986141c45fcbda7c4ff82e3ce51/acaf2b1365164127a6ee8855e734345a/textures/1b58dfe8ee714acb9a2bf778a02ac979/90aef428f143406b920801d8b102e5a0.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Core_Eye_MI_Deadlock_BaseColor_0.png",
      "TP_Cable_S0_Hair_DF_3.png",
      "TP_Cable_S0_NM_8.png",
      "TP_Cable_S0_Grenade_NM_2.png",
      "TP_Cable_S0_CableJam_DF_5.png",
      "TP_Cable_S0_Hair_NM_4.png",
      "TP_Cable_S0_Grenade_DF_1.png",
      "TP_Cable_S0_DF_7.png",
      "TP_Cable_S0_CableJam_NM_6.png"
    ]
  },
  "cypher": {
    "agentId": "cypher",
    "uid": "7270c587657a498d84344521cd9c4b43",
    "name": "Cypher | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/cypher-valorant-7270c587657a498d84344521cd9c4b43",
    "embedUrl": "https://sketchfab.com/models/7270c587657a498d84344521cd9c4b43/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/7270c587657a498d84344521cd9c4b43/thumbnails/8093c4b54ff6457496d84a452546e17f/cc4eb9444f494306bb19b2e1f2e6d019.jpeg",
    "faceCount": 16711,
    "bodyDiffuseUrl": "/sketchfab/textures/cypher_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/7270c587657a498d84344521cd9c4b43/bda1f76d41954565ba5375f70f701882/textures/c7fa49ddcab346aca1a676c0e03ba522/5b930824b9194ebead19edff8b7fec69.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/cypher_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/7270c587657a498d84344521cd9c4b43/bda1f76d41954565ba5375f70f701882/textures/52e55e7215334e12b99a12e18a44c9fe/25611d4f7c814c0489151bdf2766ac23.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "",
    "textureNames": [
      "TP_Gumshoe_S0_NM_1.png",
      "TP_Gumshoe_S0_DF_0.png"
    ]
  },
  "brimstone": {
    "agentId": "brimstone",
    "uid": "9beae7093ce8427aa48c22e2d83b3660",
    "name": "Brimstone | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/brimstone-valorant-9beae7093ce8427aa48c22e2d83b3660",
    "embedUrl": "https://sketchfab.com/models/9beae7093ce8427aa48c22e2d83b3660/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/9beae7093ce8427aa48c22e2d83b3660/thumbnails/4a244177bc8642bcb1b0d2a5a9d057b2/4b299651162e4312973fc2e287027569.jpeg",
    "faceCount": 26838,
    "bodyDiffuseUrl": "/sketchfab/textures/brimstone_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/9beae7093ce8427aa48c22e2d83b3660/c9679407ee8e4f44a6ee0f452512279b/textures/5d72881b21e54937b34dce7f6bf17886/3520ebf33b864bd7babe0e0cb93b545a.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/brimstone_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/9beae7093ce8427aa48c22e2d83b3660/c9679407ee8e4f44a6ee0f452512279b/textures/06abf258bdd5423fbd0ba069f6ae8452/6592b63a41e04304971e3e95e148a17f.jpeg",
    "hairDiffuseUrl": "",
    "remoteHairDiffuseUrl": "",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/9beae7093ce8427aa48c22e2d83b3660/c9679407ee8e4f44a6ee0f452512279b/textures/c800ee60273c41aa8cb05165263c4c94/4070d4375c7c4d7f8106df3a9200a465.jpeg",
    "textureNames": [
      "TP_Sarge_S0_NM_4.png",
      "TP_Sarge_S0_DF_3.png",
      "TP_Sarge_S0_StimPack_DF_1.png",
      "TP_Core_Eye_MI_Brimstone_BaseColor_0.png",
      "TP_Sarge_S0_StimPack_NM_2.png"
    ]
  },
  "breach": {
    "agentId": "breach",
    "uid": "a54430f93e4c40cc9b97ad9af23c94f2",
    "name": "Breach | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/breach-valorant-a54430f93e4c40cc9b97ad9af23c94f2",
    "embedUrl": "https://sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/thumbnails/e8002ae2eafb4d9f8b6ee1cc17104d0d/bdfe44caae2f4d18862b27c112352910.jpeg",
    "faceCount": 24912,
    "bodyDiffuseUrl": "/sketchfab/textures/breach_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/cbd2923c29e74b2fbde64440300555db/textures/5be4b4955d3e4efbbc38b5660f4c164d/1b0ab58937c84b4eb018fc5679106efe.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/breach_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/cbd2923c29e74b2fbde64440300555db/textures/720ba9e6a8c6445d976b8ecab4227faa/e92413155ff14ca7ba7e7c9fe941ec0a.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/breach_hair.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/cbd2923c29e74b2fbde64440300555db/textures/e3a40ecbc4304a1781c4b837f7e7677d/eb24cc705fc34192a223f2386cb66149.jpeg",
    "eyeDiffuseUrl": "https://media.sketchfab.com/models/a54430f93e4c40cc9b97ad9af23c94f2/cbd2923c29e74b2fbde64440300555db/textures/dc036eabbaef4f17bedb4017c068d4d5/ec00f0d7dc3a479c9c166fb9c79fc113.png",
    "textureNames": [
      "TP_Breach_S0_Hair_NM_2.png",
      "TP_Breach_S0_DF_3.png",
      "TP_Breach_S0_NM_4.png",
      "TP_Core_Eye_MI_Breach_BaseColor_0.png",
      "TP_Breach_S0_Hair_DF_1.png"
    ]
  },
  "astra": {
    "agentId": "astra",
    "uid": "8cf668924bb94c17937cf976a3079542",
    "name": "Astra | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/astra-valorant-8cf668924bb94c17937cf976a3079542",
    "embedUrl": "https://sketchfab.com/models/8cf668924bb94c17937cf976a3079542/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/8cf668924bb94c17937cf976a3079542/thumbnails/b2588ec98c3a46e2a54a8be3046278a1/300910e398344f9c9ee4759e985dc3ca.jpeg",
    "faceCount": 25729,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_astra_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/8cf668924bb94c17937cf976a3079542/a47bf329d84b43c8b97a391398b0caff/textures/1264f511b36f42e9b4b218e846af9e29/5b7fdd348ba94fe39deee7c27cca044d.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_astra_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/8cf668924bb94c17937cf976a3079542/a47bf329d84b43c8b97a391398b0caff/textures/9c089b7ab1eb434da2dc4284438b7305/f0a1a5be70b74a67bd7d4389cd1a81fb.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_astra_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/8cf668924bb94c17937cf976a3079542/a47bf329d84b43c8b97a391398b0caff/textures/5d0fcfcd9f9b4566ae741db7d2d2b817/f6d8942e7e5a4f82929c9b5c365fedef.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": [
      "TP_Rift_S0_DF_3.png",
      "TP_Rift_S0_Hair_DF_1.png",
      "TP_Rift_S0_NM_4.png",
      "TP_Rift_S0_Hair_NM_2.png",
      "TP_Core_Eye_MI_Astra_BaseColor_0.png"
    ]
  },
  "tejo": {
    "agentId": "tejo",
    "uid": "e4f5bd1b991d47f2a28a621fe33410fe",
    "name": "Tejo | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/tejo-valorant-e4f5bd1b991d47f2a28a621fe33410fe",
    "embedUrl": "https://sketchfab.com/models/e4f5bd1b991d47f2a28a621fe33410fe/embed",
    "thumbnailUrl": "https://media.sketchfab.com/models/e4f5bd1b991d47f2a28a621fe33410fe/thumbnails/409f2db2c3cc4e6596cf7b9d0ac988bb/642d813085dd4e6cb8a11cc04cb9db06.jpeg",
    "faceCount": 25469,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_tejo_body_df.jpg",
    "remoteBodyDiffuseUrl": "https://media.sketchfab.com/models/e4f5bd1b991d47f2a28a621fe33410fe/5b6ad8447c964310a7e2bf89ceec0006/textures/4359a725628e41caae90edc64e1ac7d1/ff0d48eef1c14afc9cb6f74fd64e9bd4.jpeg",
    "bodyNormalUrl": "/sketchfab/textures/ka_tejo_body_nm.jpg",
    "remoteBodyNormalUrl": "https://media.sketchfab.com/models/e4f5bd1b991d47f2a28a621fe33410fe/5b6ad8447c964310a7e2bf89ceec0006/textures/1ec2049614b2452a82c85c471323c22e/49610181dcfe47599dd7f54afbb54e4b.jpeg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_tejo_hair_df.jpg",
    "remoteHairDiffuseUrl": "https://media.sketchfab.com/models/e4f5bd1b991d47f2a28a621fe33410fe/5b6ad8447c964310a7e2bf89ceec0006/textures/9a6f369e32be44719b7723146a74897b/e01c972ec4da4367bf7fffeafbb72131.jpeg",
    "eyeDiffuseUrl": "/sketchfab/textures/breach_eye.jpg",
    "textureNames": [
      "TP_Cashew_Glasses_Grad_0.png",
      "ABTP_Cashew_S0_Q_Semtex_NM_4.png",
      "TP_Cashew_S0_Drone_NM_2.png",
      "TP_Cashew_S0_DF_7.png",
      "TP_Cashew_S0_Hair_NM_6.png",
      "ABTP_Cashew_S0_Q_Semtex_DF_3.png",
      "TP_Cashew_S0_NM_8.png",
      "TP_Cashew_S0_Hair_DF_5.png",
      "TP_Cashew_S0_Drone_Proxy_DF_1.png"
    ]
  },
  "chamber": {
    "agentId": "chamber",
    "uid": "56653a38debc43b0a80f20c4385cdd1a",
    "name": "Chamber | Valorant",
    "viewerUrl": "https://sketchfab.com/3d-models/chamber-valorant-3d-model-56653a38debc43b0a80f20c4385cdd1a",
    "embedUrl": "https://sketchfab.com/models/56653a38debc43b0a80f20c4385cdd1a/embed",
    "thumbnailUrl": "https://media.valorant-api.com/agents/22697a3d-45bf-8dd7-4fec-84a9e28c69d7/displayicon.png",
    "faceCount": 43331,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_chamber_body_df.jpg",
    "remoteBodyDiffuseUrl": "/sketchfab/textures/ka_chamber_body_df.jpg",
    "bodyNormalUrl": "/sketchfab/textures/ka_chamber_body_nm.jpg",
    "remoteBodyNormalUrl": "/sketchfab/textures/ka_chamber_body_nm.jpg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_chamber_hair_df.jpg",
    "remoteHairDiffuseUrl": "/sketchfab/textures/ka_chamber_hair_df.jpg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": ["TP_Deadeye_S0_DF.png", "TP_Deadeye_S0_NM.png", "TP_Deadeye_S0_Hair_DF.png"]
  },
  "miks": {
    "agentId": "miks",
    "uid": "d7a51cd0014b4690ba6ef3a87cde23bd",
    "name": "MIKS | Valorant Agent",
    "viewerUrl": "https://sketchfab.com/3d-models/miks-valorant-agent-d7a51cd0014b4690ba6ef3a87cde23bd",
    "embedUrl": "https://sketchfab.com/models/d7a51cd0014b4690ba6ef3a87cde23bd/embed",
    "thumbnailUrl": "https://media.valorant-api.com/agents/e370fa57-4757-3604-3648-499e1f642d3f/displayicon.png",
    "faceCount": 42635,
    "bodyDiffuseUrl": "/sketchfab/textures/ka_miks_body_df.jpg",
    "remoteBodyDiffuseUrl": "/sketchfab/textures/ka_miks_body_df.jpg",
    "bodyNormalUrl": "/sketchfab/textures/ka_miks_body_nm.jpg",
    "remoteBodyNormalUrl": "/sketchfab/textures/ka_miks_body_nm.jpg",
    "hairDiffuseUrl": "/sketchfab/textures/ka_miks_hair_df.jpg",
    "remoteHairDiffuseUrl": "/sketchfab/textures/ka_miks_hair_df.jpg",
    "eyeDiffuseUrl": "/sketchfab/textures/ka_core_eye_df.jpg",
    "textureNames": ["TP_Miks_S0_DF.png", "TP_Miks_S0_NM.png", "TP_Miks_S0_Hair_DF.png"]
  }
};
