/* Shared header behaviour for the pages other than the topic index: notebooks count and search. */
(function(){
  // notebooks count: marks kept by marks.js (the old Study list until that has run once)
  try{var st=JSON.parse(localStorage.getItem('cfm-v1')||'null'),n=0;
    if(st&&st.marks){for(var k in st.marks)if(!st.marks[k].d)n++}else n=(JSON.parse(localStorage.getItem('cfi-saved')||'[]')||[]).length;
    var m=document.getElementById('msc');if(m&&n)m.textContent=' ('+n.toLocaleString('en-US')+')'}catch(e){}
  var f=document.getElementById('gform');
  if(f)f.addEventListener('submit',function(e){e.preventDefault();var q=document.getElementById('gq').value.trim();if(q.length<2){document.getElementById('gq').focus();return}location.href='search.html#q='+encodeURIComponent(q)});
})();
